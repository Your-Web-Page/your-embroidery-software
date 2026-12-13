// The bridge for the web editor, in one file: nothing to build, nothing to
// install. A page served from the internet cannot open a socket to a machine on
// this computer's network, so this program sits on the computer that can and
// answers the page over the loopback address.
//
// Run it with Java 11 or newer, from the folder this file is in:
//
//   java YesBridge.java serve --allow https://your-yes-site.example
//
// It listens on http://127.0.0.1:47810 and only takes pages from localhost, from
// the desktop app, and from the addresses given with --allow. This is the same
// bridge as `yes-link serve` (crates/yes-link), so the editor cannot tell them
// apart. Windows does not warn about a .java file: java.exe is the signed part.

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.BufferedReader;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class YesBridge {
    static final int DEFAULT_PORT = 47810;
    /** The largest design the bridge takes: an endless body must not become endless memory. */
    static final int MAX_BODY = 16 * 1024 * 1024;
    static final int MAX_READ = 32 * 1024 * 1024;
    static final int CONNECT_TIMEOUT = 10_000;
    static final int IO_TIMEOUT = 10_000;
    static final int BANNER_TIMEOUT = 120;
    static final int MAX_WORKERS = 256;
    static final String VERSION = "yes-bridge-java 1";

    /** Interface names that are not the network the machine is on. */
    static final String[] VIRTUAL = { "virtual", "vethernet", "vbox", "vmware", "hyper-v", "docker", "wsl", "tap", "tun", "loopback", "tailscale" };

    static final String USAGE =
            "yes-bridge — the bridge the web editor uses to reach an embroidery machine\n"
                    + "\n"
                    + "  java YesBridge.java serve [--port 47810] [--allow <page address>]...\n"
                    + "\n"
                    + "The bridge listens on 127.0.0.1 only. A page on localhost may use it; a page\n"
                    + "served from somewhere else has to be named with --allow.";

    static List<String> allow = new ArrayList<>();

    public static void main(String[] args) throws Exception {
        String command = args.length == 0 ? "" : args[0];
        if (command.equals("-h") || command.equals("--help") || command.equals("help")) {
            System.out.println(USAGE);
            return;
        }
        if (!command.equals("serve")) {
            System.err.println("yes-bridge: " + (command.isEmpty() ? "no command" : command + " is not a command"));
            System.err.println(USAGE);
            System.exit(1);
        }
        int port = DEFAULT_PORT;
        List<String> allowed = new ArrayList<>();
        for (int i = 1; i < args.length; i++) {
            String value = i + 1 < args.length ? args[i + 1] : null;
            if (args[i].equals("--port") && value != null) {
                port = Integer.parseInt(value.trim());
                i++;
            } else if (args[i].equals("--allow") && value != null) {
                allowed.add(value);
                i++;
            }
        }
        allow = allowed;
        serve(port);
    }

    static void serve(int port) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), port), 0);
        server.createContext("/", YesBridge::handle);
        server.setExecutor(Executors.newFixedThreadPool(16));
        System.out.println("yes-bridge: bridge on http://127.0.0.1:" + port);
        System.out.print("  pages allowed: localhost, tauri://localhost");
        if (!allow.isEmpty()) System.out.print(", " + String.join(", ", allow));
        System.out.println();
        server.start();
    }

    /** One request: check the page, take the body, answer with JSON or the design itself. */
    static void handle(HttpExchange exchange) throws IOException {
        Headers request = exchange.getRequestHeaders();
        String origin = request.getFirst("Origin");
        String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);
        URI uri = exchange.getRequestURI();
        String path = uri.getPath();
        String query = uri.getRawQuery() == null ? "" : uri.getRawQuery();
        try {
            if (origin != null && !originAllowed(origin)) {
                json(exchange, 403, origin, "{\"error\":\"" + quote("this page may not use the bridge: start it with --allow <the page's address>") + "\"}");
                return;
            }
            // A browser asks first whether the page may talk to a private address.
            if (method.equals("OPTIONS")) {
                cors(exchange.getResponseHeaders(), origin);
                exchange.sendResponseHeaders(204, -1);
                exchange.close();
                return;
            }
            if (method.equals("GET") && path.equals("/health")) {
                json(exchange, 200, origin, "{\"yes\":true,\"version\":\"" + quote(VERSION) + "\"}");
                return;
            }
            if (method.equals("GET") && path.equals("/machines")) {
                json(exchange, 200, origin, machines(query));
                return;
            }
            // A design comes back as the file itself, not as JSON around it.
            if (method.equals("GET") && path.equals("/file")) {
                octets(exchange, origin, designOf(query));
                return;
            }
            if (method.equals("POST") && path.equals("/send")) {
                byte[] body = body(exchange);
                json(exchange, 200, origin, handOver(request, body));
                return;
            }
            if (method.equals("GET") && path.equals("/files")) {
                json(exchange, 200, origin, filesOf(query));
                return;
            }
            if (method.equals("POST") && path.equals("/delete")) {
                body(exchange);
                json(exchange, 200, origin, deleteOf(request));
                return;
            }
            if (method.equals("GET") && path.equals("/emb/files")) {
                json(exchange, 200, origin, embFilesOf(query));
                return;
            }
            if (method.equals("POST") && path.equals("/emb/send")) {
                byte[] body = body(exchange);
                json(exchange, 200, origin, embSendOf(request, body));
                return;
            }
            json(exchange, 404, origin, "{\"error\":\"there is no such route\"}");
        } catch (Api e) {
            json(exchange, e.status, origin, "{\"error\":\"" + quote(e.getMessage()) + "\"}");
        } catch (IOException e) {
            // the page hung up, or the answer could not be written
            exchange.close();
        } catch (RuntimeException e) {
            json(exchange, 500, origin, "{\"error\":\"" + quote(String.valueOf(e.getMessage())) + "\"}");
        }
    }

    /** A request that cannot be answered as it stands: its status and its reason. */
    static class Api extends Exception {
        private static final long serialVersionUID = 1L;

        final int status;

        Api(int status, String message) {
            super(message);
            this.status = status;
        }
    }

    static void cors(Headers headers, String origin) {
        if (origin != null) {
            headers.set("Access-Control-Allow-Origin", origin);
            headers.set("Vary", "Origin");
        } else {
            headers.set("Access-Control-Allow-Origin", "*");
        }
        headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        // the browser's own list of headers is safer to echo than a guess
        headers.set("Access-Control-Allow-Headers", "*");
        headers.set("Access-Control-Allow-Private-Network", "true");
    }

    static void json(HttpExchange exchange, int status, String origin, String text) throws IOException {
        Headers headers = exchange.getResponseHeaders();
        headers.set("Content-Type", "application/json");
        headers.set("Cache-Control", "no-store");
        cors(headers, origin);
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length);
        OutputStream out = exchange.getResponseBody();
        out.write(bytes);
        out.flush();
        exchange.close();
    }

    static void octets(HttpExchange exchange, String origin, byte[] bytes) throws IOException {
        Headers headers = exchange.getResponseHeaders();
        headers.set("Content-Type", "application/octet-stream");
        headers.set("Cache-Control", "no-store");
        cors(headers, origin);
        exchange.sendResponseHeaders(200, bytes.length);
        OutputStream out = exchange.getResponseBody();
        out.write(bytes);
        out.flush();
        exchange.close();
    }

    static byte[] body(HttpExchange exchange) throws IOException, Api {
        String length = exchange.getRequestHeaders().getFirst("Content-Length");
        int wanted = 0;
        if (length != null) {
            try {
                wanted = Integer.parseInt(length.trim());
            } catch (NumberFormatException e) {
                wanted = 0;
            }
        }
        if (wanted > MAX_BODY) throw new Api(413, "that design is larger than 16 MB");
        ByteArrayOutputStream buffer = new ByteArrayOutputStream(Math.max(0, wanted));
        byte[] chunk = new byte[64 * 1024];
        int read;
        InputStream in = exchange.getRequestBody();
        while ((read = in.read(chunk)) > 0) {
            buffer.write(chunk, 0, read);
            if (buffer.size() > MAX_BODY) throw new Api(413, "that design is larger than 16 MB");
        }
        return buffer.toByteArray();
    }

    /** Every machine that answers on this computer's networks. */
    static String machines(String query) throws Api {
        List<Integer> ports = parsePorts(value(query, "ports"));
        int timeout = 250;
        String asked = value(query, "timeout");
        if (asked != null && !asked.trim().isEmpty()) {
            try {
                timeout = Integer.parseInt(asked.trim());
            } catch (NumberFormatException e) {
                timeout = 250;
            }
        }
        timeout = Math.max(50, Math.min(2000, timeout));
        List<int[]> networks = localNetworks();
        if (networks.isEmpty()) throw new Api(503, "this computer is not on a network");
        List<Device> devices = scan(networks, ports, timeout);
        StringBuilder out = new StringBuilder("{\"devices\":[");
        for (int i = 0; i < devices.size(); i++) {
            Device device = devices.get(i);
            if (i > 0) out.append(',');
            out.append("{\"ip\":\"").append(quote(device.ip)).append("\",\"port\":").append(device.port).append(",\"banner\":");
            out.append(device.banner == null ? "null" : "\"" + quote(device.banner) + "\"");
            out.append('}');
        }
        return out.append("]}").toString();
    }

    static class Device {
        final String ip;
        final int port;
        final String banner;

        Device(String ip, int port, String banner) {
            this.ip = ip;
            this.port = port;
            this.banner = banner;
        }
    }

    /** Every /24 this computer has an address on, one entry per network. */
    static List<int[]> localNetworks() {
        List<int[]> out = new ArrayList<>();
        try {
            for (NetworkInterface card : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                try {
                    if (card.isLoopback() || !card.isUp()) continue;
                    String name = (String.valueOf(card.getName()) + " " + String.valueOf(card.getDisplayName())).toLowerCase(Locale.ROOT);
                    boolean virtual = false;
                    for (String skip : VIRTUAL) {
                        if (name.contains(skip)) {
                            virtual = true;
                            break;
                        }
                    }
                    if (virtual) continue;
                    for (InterfaceAddress address : card.getInterfaceAddresses()) {
                        InetAddress ip = address.getAddress();
                        if (!(ip instanceof Inet4Address) || ip.isLoopbackAddress() || ip.isLinkLocalAddress() || ip.isAnyLocalAddress()) continue;
                        byte[] bytes = ip.getAddress();
                        int[] base = { bytes[0] & 0xff, bytes[1] & 0xff, bytes[2] & 0xff };
                        boolean seen = false;
                        for (int[] other : out) {
                            if (Arrays.equals(other, base)) {
                                seen = true;
                                break;
                            }
                        }
                        if (!seen) out.add(base);
                    }
                } catch (IOException | RuntimeException ignored) {
                    // a card that cannot be read is not a network to search
                }
            }
        } catch (IOException | RuntimeException ignored) {
            // no interfaces at all
        }
        return out;
    }

    /** The ports to try, from a list like "9100, 515". */
    static List<Integer> parsePorts(String text) {
        Set<Integer> out = new HashSet<>();
        if (text != null) {
            for (String part : text.split("[,; \t\n]")) {
                String value = part.trim();
                if (value.isEmpty()) continue;
                try {
                    int port = Integer.parseInt(value);
                    if (port > 0 && port <= 65535) out.add(port);
                } catch (NumberFormatException ignored) {
                    // not a port
                }
            }
        }
        if (out.isEmpty()) {
            out.add(9100);
            out.add(515);
        }
        List<Integer> sorted = new ArrayList<>(out);
        Collections.sort(sorted);
        return sorted;
    }

    /** Every machine that answers, sorted by address and port. */
    static List<Device> scan(List<int[]> networks, List<Integer> ports, int timeoutMs) {
        final List<Device> found = Collections.synchronizedList(new ArrayList<Device>());
        List<Callable<Void>> tasks = new ArrayList<>();
        for (int[] base : networks) {
            for (int last = 1; last <= 254; last++) {
                for (int port : ports) {
                    final String ip = base[0] + "." + base[1] + "." + base[2] + "." + last;
                    final int p = port;
                    tasks.add(() -> {
                        Device device = probe(ip, p, timeoutMs);
                        if (device != null) found.add(device);
                        return null;
                    });
                }
            }
        }
        if (tasks.isEmpty()) return new ArrayList<>();
        ExecutorService pool = Executors.newFixedThreadPool(Math.min(tasks.size(), MAX_WORKERS));
        try {
            // each connect is bounded by the timeout, so this returns in a few waves
            List<Future<Void>> futures = pool.invokeAll(tasks);
            for (Future<Void> future : futures) future.get();
        } catch (Exception ignored) {
            // what answered so far is still an answer
        } finally {
            pool.shutdownNow();
        }
        List<Device> devices = new ArrayList<>(found);
        devices.sort(Comparator.comparingLong((Device d) -> ipKey(d.ip)).thenComparingInt(d -> d.port));
        List<Device> unique = new ArrayList<>();
        for (Device device : devices) {
            Device last = unique.isEmpty() ? null : unique.get(unique.size() - 1);
            if (last == null || !last.ip.equals(device.ip) || last.port != device.port) unique.add(device);
        }
        return unique;
    }

    static long ipKey(String ip) {
        String[] parts = ip.split("\\.");
        long key = 0;
        for (int i = 0; i < 4 && i < parts.length; i++) {
            long octet;
            try {
                octet = Long.parseLong(parts[i]);
            } catch (NumberFormatException e) {
                octet = 0;
            }
            key = (key << 8) | (octet & 0xff);
        }
        return key;
    }

    /** Connect to one address and keep it when it answers. */
    static Device probe(String ip, int port, int timeoutMs) {
        Socket socket = new Socket();
        try {
            socket.connect(new InetSocketAddress(InetAddress.getByName(ip), port), timeoutMs);
            String banner = greeting(socket);
            return new Device(ip, port, banner);
        } catch (IOException | RuntimeException e) {
            return null;
        } finally {
            closeQuietly(socket);
        }
    }

    /** What a machine says the moment it is connected to, if it says anything. */
    static String greeting(Socket socket) {
        try {
            socket.setSoTimeout(BANNER_TIMEOUT);
            byte[] buffer = new byte[64];
            int read = socket.getInputStream().read(buffer);
            if (read <= 0) return null;
            StringBuilder text = new StringBuilder();
            for (int i = 0; i < read; i++) {
                char c = (char) (buffer[i] & 0xff);
                if (c >= 32) text.append(c);
            }
            String trimmed = text.toString().trim();
            return trimmed.isEmpty() ? null : trimmed;
        } catch (IOException e) {
            return null;
        }
    }

    /** Send one design to one machine: the body is the file, the headers say where. */
    static String handOver(Headers headers, byte[] bytes) throws Api {
        String ip = trimToEmpty(headers.getFirst("x-machine-ip"));
        if (!ip.matches("\\d{1,3}(\\.\\d{1,3}){3}")) throw new Api(400, "x-machine-ip has to be an address like 192.168.2.46");
        int port = 9100;
        String asked = trimToEmpty(headers.getFirst("x-machine-port"));
        if (!asked.isEmpty()) {
            try {
                port = Integer.parseInt(asked);
            } catch (NumberFormatException e) {
                throw new Api(400, "x-machine-port is not a port");
            }
        }
        String protocol = trimToEmpty(headers.getFirst("x-machine-protocol")).toLowerCase(Locale.ROOT);
        if (!protocol.equals("lpr") && !protocol.equals("raw")) protocol = port == 515 ? "lpr" : "raw";
        String name = percentDecode(headers.getFirst("x-job-name") == null ? "design.dst" : headers.getFirst("x-job-name"));
        if (bytes.length == 0) throw new Api(400, "the request has no design in it");
        int sent = sendDesign(ip, port, protocol, name, bytes);
        return "{\"sent\":" + sent + ",\"ip\":\"" + quote(ip) + "\",\"port\":" + port + "}";
    }

    static int sendDesign(String ip, int port, String protocol, String name, byte[] bytes) throws Api {
        Socket socket = new Socket();
        try {
            socket.connect(new InetSocketAddress(InetAddress.getByName(ip), port), CONNECT_TIMEOUT);
            socket.setSoTimeout(IO_TIMEOUT);
            if (protocol.equals("lpr")) lpr(socket, name, bytes);
            else raw(socket, bytes);
            return bytes.length;
        } catch (IOException e) {
            throw new Api(502, "cannot reach " + ip + ":" + port + ": " + e.getMessage());
        } finally {
            closeQuietly(socket);
        }
    }

    /** Raw (port 9100): the file is the whole connection. */
    static void raw(Socket socket, byte[] bytes) throws IOException {
        OutputStream out = socket.getOutputStream();
        out.write(bytes);
        out.flush();
        // Some machines wait for the end of the stream before they store the job.
        socket.shutdownOutput();
    }

    /** LPR (port 515), in the order RFC 1179 asks for. */
    static void lpr(Socket socket, String jobName, byte[] bytes) throws IOException, Api {
        String host = socket.getLocalAddress().getHostAddress();
        String job = jobNameForWire(jobName);
        String user = userName();
        OutputStream out = socket.getOutputStream();
        InputStream in = socket.getInputStream();

        // 1. the queue to print on, and its answer
        out.write(("\u0002lp\n").getBytes(StandardCharsets.US_ASCII));
        out.flush();
        acknowledge(in, "queue request");

        // 2. the control file: who is printing, what it is called, and the name
        //    of the data file that follows
        String control = "H" + host + "\nP" + user + "\nJ" + job + "\nfdfA001" + host + "\nUdfA001" + host + "\nN" + job + "\n";
        transmit(out, "cfA001" + host, control.getBytes(StandardCharsets.US_ASCII));
        acknowledge(in, "control file");

        // 3. the design itself
        transmit(out, "dfA001" + host, bytes);
        acknowledge(in, "design");
    }

    /** One file of an LPR job: its length and name, its bytes, and the byte that ends it. */
    static void transmit(OutputStream out, String name, byte[] body) throws IOException {
        out.write(("\u0002" + body.length + " " + name + "\n").getBytes(StandardCharsets.US_ASCII));
        out.write(body);
        out.write(0);
        out.flush();
    }

    /** The printer's answer to a step: zero means go on, anything else is a refusal. */
    static void acknowledge(InputStream in, String step) throws IOException, Api {
        int ack = in.read();
        if (ack < 0) throw new Api(502, "the printer did not answer the " + step);
        if (ack != 0) throw new Api(502, "the printer refused the " + step + " (it answered " + ack + ")");
    }

    /** A job name with nothing in it that a control file's line breaks would eat. */
    static String jobNameForWire(String name) {
        StringBuilder cleaned = new StringBuilder();
        for (char c : name.toCharArray()) {
            if ((c >= 32 && c < 127) && cleaned.length() < 80) cleaned.append(c);
        }
        String text = cleaned.toString().trim();
        return text.isEmpty() ? "design.dst" : text;
    }

    static String userName() {
        for (String key : new String[] { "USERNAME", "USER", "LOGNAME" }) {
            String value = System.getenv(key);
            if (value != null && !value.trim().isEmpty()) return jobNameForWire(value);
        }
        return "yes";
    }

    /** The designs a machine keeps, over its own file service (FTP). */
    static String filesOf(String query) throws Api {
        FtpTarget target = targetOf(query, false);
        List<MachineFile> files = Ftp.list(target);
        StringBuilder out = new StringBuilder("{\"files\":[");
        for (int i = 0; i < files.size(); i++) {
            MachineFile file = files.get(i);
            if (i > 0) out.append(',');
            out.append("{\"name\":\"").append(quote(file.name)).append("\",\"size\":").append(file.size).append(",\"modified\":");
            out.append(file.modified == null ? "null" : "\"" + quote(file.modified) + "\"");
            out.append(",\"isDir\":").append(file.isDir).append('}');
        }
        out.append("],\"path\":\"").append(quote(target.path)).append("\"}");
        return out.toString();
    }

    /** One design, byte for byte. */
    static byte[] designOf(String query) throws Api {
        FtpTarget target = targetOf(query, true);
        String name = designName(value(query, "name"));
        return Ftp.read(target, name);
    }

    /** Remove one design from the machine. */
    static String deleteOf(Headers headers) throws Api {
        FtpTarget target = fileTarget(
                trimToEmpty(headers.getFirst("x-machine-ip")),
                trimToEmpty(headers.getFirst("x-machine-port")),
                trimToEmpty(headers.getFirst("x-file-path")),
                trimToEmpty(headers.getFirst("x-machine-user")),
                trimToEmpty(headers.getFirst("x-machine-password")));
        String name = designName(percentDecode(headers.getFirst("x-file-name") == null ? "" : headers.getFirst("x-file-name")));
        Ftp.remove(target, name);
        return "{\"deleted\":true,\"name\":\"" + quote(name) + "\"}";
    }

    /** The designs the machine lists over its own protocol (port 222). */
    static String embFilesOf(String query) throws Api {
        String ip = embIp(value(query, "ip"));
        List<Design> designs = Emb.list(ip);
        StringBuilder out = new StringBuilder("{\"designs\":[");
        for (int i = 0; i < designs.size(); i++) {
            Design design = designs.get(i);
            if (i > 0) out.append(',');
            out.append("{\"name\":\"").append(quote(design.name)).append("\",\"index\":").append(design.index).append(",\"size\":").append(design.size).append('}');
        }
        out.append("],\"ip\":\"").append(quote(ip)).append("\"}");
        return out.toString();
    }

    /** Put one design on the machine, under a free name when that one is taken. */
    static String embSendOf(Headers headers, byte[] bytes) throws Api {
        String ip = embIp(trimToEmpty(headers.getFirst("x-machine-ip")));
        String name = percentDecode(headers.getFirst("x-job-name") == null ? "design.dst" : headers.getFirst("x-job-name"));
        if (bytes.length == 0) throw new Api(400, "the request has no design in it");
        Sent sent = Emb.sendUnique(ip, name, bytes);
        return "{\"name\":\"" + quote(sent.name) + "\",\"blocks\":" + sent.blocks + ",\"renamed\":" + sent.renamed + "}";
    }

    static String embIp(String text) throws Api {
        String ip = trimToEmpty(text);
        if (!ip.matches("\\d{1,3}(\\.\\d{1,3}){3}")) throw new Api(400, ip + " is not an address like 192.168.2.43");
        return ip;
    }

    static FtpTarget targetOf(String query, boolean needsName) throws Api {
        return fileTarget(
                trimToEmpty(value(query, "ip")),
                trimToEmpty(value(query, "port")),
                trimToEmpty(value(query, "path")),
                trimToEmpty(value(query, "user")),
                trimToEmpty(value(query, "password")));
    }

    static FtpTarget fileTarget(String ip, String port, String path, String user, String password) throws Api {
        String address = trimToEmpty(ip);
        if (!address.matches("\\d{1,3}(\\.\\d{1,3}){3}")) throw new Api(400, address + " is not an address like 192.168.2.46");
        int number = 0;
        if (!trimToEmpty(port).isEmpty()) {
            try {
                number = Integer.parseInt(port.trim());
            } catch (NumberFormatException e) {
                throw new Api(400, port + " is not a port");
            }
        }
        FtpTarget target = FtpTarget.anonymous(address, number);
        if (!trimToEmpty(path).isEmpty()) target.path = path.trim();
        if (!trimToEmpty(user).isEmpty()) target.user = user.trim();
        if (password != null && !password.isEmpty()) target.password = password;
        return target;
    }

    /** The name of a design as the machine listed it: nothing that could walk out of its folder. */
    static String designName(String name) throws Api {
        String trimmed = name == null ? "" : name.trim();
        if (trimmed.isEmpty()) throw new Api(400, "no design was named");
        if (trimmed.contains("/") || trimmed.contains("\\") || trimmed.contains("..") || trimmed.startsWith(".")) {
            throw new Api(400, trimmed + " is not a design on the machine");
        }
        return trimmed;
    }

    /** A page at localhost, on the desktop shell's own origin, or one given with --allow. */
    static boolean originAllowed(String origin) {
        String text = origin.trim();
        while (text.endsWith("/")) text = text.substring(0, text.length() - 1);
        String rest = null;
        if (text.startsWith("http://")) rest = text.substring("http://".length());
        else if (text.startsWith("https://")) rest = text.substring("https://".length());
        if (rest != null) {
            int slash = rest.indexOf('/');
            String authority = slash >= 0 ? rest.substring(0, slash) : rest;
            String host = authority;
            int colon = authority.lastIndexOf(':');
            if (colon > 0 && authority.indexOf(']') < colon) host = authority.substring(0, colon);
            if (host.equals("localhost") || host.equals("127.0.0.1") || host.equals("[::1]") || host.equals("::1")) return true;
        }
        if (text.equals("tauri://localhost")) return true;
        for (String allowed : allow) {
            String candidate = allowed.trim();
            while (candidate.endsWith("/")) candidate = candidate.substring(0, candidate.length() - 1);
            if (candidate.equals(text)) return true;
        }
        return false;
    }

    static String value(String query, String name) {
        if (query == null || query.isEmpty()) return null;
        for (String pair : query.split("&")) {
            int equals = pair.indexOf('=');
            if (equals < 0) continue;
            if (percentDecode(pair.substring(0, equals)).equals(name)) return percentDecode(pair.substring(equals + 1));
        }
        return null;
    }

    static String percentDecode(String text) {
        if (text == null) return "";
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream out = new ByteArrayOutputStream(bytes.length);
        int i = 0;
        while (i < bytes.length) {
            if (bytes[i] == '%' && i + 2 < bytes.length) {
                int high = hex(bytes[i + 1]);
                int low = hex(bytes[i + 2]);
                if (high >= 0 && low >= 0) {
                    out.write(high * 16 + low);
                    i += 3;
                    continue;
                }
            }
            out.write(bytes[i]);
            i++;
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    static int hex(byte b) {
        if (b >= '0' && b <= '9') return b - '0';
        if (b >= 'a' && b <= 'f') return b - 'a' + 10;
        if (b >= 'A' && b <= 'F') return b - 'A' + 10;
        return -1;
    }

    /** Text as a JSON string's inside: quotes, backslashes and control characters. */
    static String quote(String text) {
        if (text == null) return "";
        StringBuilder out = new StringBuilder(text.length() + 8);
        for (char c : text.toCharArray()) {
            switch (c) {
                case '"':
                    out.append("\\\"");
                    break;
                case '\\':
                    out.append("\\\\");
                    break;
                case '\n':
                    out.append("\\n");
                    break;
                case '\r':
                    out.append("\\r");
                    break;
                case '\t':
                    out.append("\\t");
                    break;
                default:
                    if (c < 32) out.append(String.format("\\u%04x", (int) c));
                    else out.append(c);
            }
        }
        return out.toString();
    }

    static String trimToEmpty(String text) {
        return text == null ? "" : text.trim();
    }

    static void closeQuietly(Closeable closeable) {
        if (closeable == null) return;
        try {
            closeable.close();
        } catch (IOException ignored) {
            // nothing left to do about it
        }
    }

    // ------------------------------------------------------------------ files

    /** Where a machine's file service is, and what to log in with. */
    static class FtpTarget {
        String ip;
        int port;
        String user = "anonymous";
        String password = "anonymous@";
        String path = "/";

        static FtpTarget anonymous(String ip, int port) {
            FtpTarget target = new FtpTarget();
            target.ip = ip;
            target.port = port == 0 ? 21 : port;
            return target;
        }
    }

    /** One entry of a machine's file list. */
    static class MachineFile {
        String name;
        long size;
        String modified;
        boolean isDir;
    }

    /** One conversation with a machine's file service, over its one control connection. */
    static class Ftp implements Closeable {
        Socket control;
        BufferedReader reader;
        OutputStream out;

        static Ftp connect(FtpTarget target) throws Api {
            Ftp ftp = new Ftp();
            try {
                ftp.control = new Socket();
                ftp.control.connect(new InetSocketAddress(InetAddress.getByName(target.ip), target.port), CONNECT_TIMEOUT);
                ftp.control.setSoTimeout(IO_TIMEOUT);
                ftp.reader = new BufferedReader(new InputStreamReader(ftp.control.getInputStream(), StandardCharsets.ISO_8859_1));
                ftp.out = ftp.control.getOutputStream();
            } catch (IOException e) {
                closeQuietly(ftp);
                throw new Api(502, "cannot reach " + target.ip + ":" + target.port + ": " + e.getMessage());
            }
            try {
                Reply reply = ftp.reply();
                if (reply.code != 220) throw new Api(502, target.ip + ":" + target.port + " is not a file service (" + reply.code + ": " + reply.text + ")");
                ftp.login(target);
                return ftp;
            } catch (Api | IOException e) {
                closeQuietly(ftp);
                if (e instanceof Api) throw (Api) e;
                throw new Api(502, "the machine did not answer: " + e.getMessage());
            }
        }

        void login(FtpTarget target) throws Api, IOException {
            String user = target.user.trim().isEmpty() ? "anonymous" : target.user.trim();
            Reply reply = command("USER " + user);
            if (reply.code == 230) return;
            if (reply.code != 331) throw new Api(502, refusedLogin(reply));
            String password = target.password.isEmpty() ? "anonymous@" : target.password;
            reply = command("PASS " + password);
            if (reply.code != 230 && reply.code != 202) throw new Api(502, refusedLogin(reply));
        }

        String refusedLogin(Reply reply) {
            return "the machine refused the login (" + reply.code + ": " + reply.text.trim() + ")";
        }

        void binary() throws Api, IOException {
            Reply reply = command("TYPE I");
            if (reply.code >= 400) throw new Api(502, "the machine would not switch to a binary transfer (" + reply.code + ": " + reply.text.trim() + ")");
        }

        /** The connection a listing or a design comes down. */
        Socket passive(FtpTarget target) throws Api, IOException {
            Reply reply = command("PASV");
            if (reply.code != 227) throw new Api(502, "the machine would not open a data connection (" + reply.code + ": " + reply.text.trim() + ")");
            int[] numbers = passiveNumbers(reply.text);
            if (numbers == null) throw new Api(502, "the machine's data address is not one: " + reply.text.trim());
            int port = numbers[4] * 256 + numbers[5];
            if (port == 0) throw new Api(502, "the machine offered port 0 for its data connection");
            // A server behind a router sometimes names 0.0.0.0: the machine's own address answers.
            String ip = numbers[0] == 0 ? target.ip : numbers[0] + "." + numbers[1] + "." + numbers[2] + "." + numbers[3];
            Socket data = new Socket();
            try {
                data.connect(new InetSocketAddress(InetAddress.getByName(ip), port), CONNECT_TIMEOUT);
                data.setSoTimeout(IO_TIMEOUT);
                return data;
            } catch (IOException e) {
                closeQuietly(data);
                throw new Api(502, "cannot open the machine's data connection: " + e.getMessage());
            }
        }

        Reply command(String text) throws Api, IOException {
            String line = text.replace("\r", "").replace("\n", "");
            out.write((line + "\r\n").getBytes(StandardCharsets.ISO_8859_1));
            out.flush();
            return reply();
        }

        Reply reply() throws Api, IOException {
            StringBuilder text = new StringBuilder();
            int code = 0;
            while (true) {
                String line = reader.readLine();
                if (line == null) throw new Api(502, "the machine closed the connection");
                if (line.length() < 3) throw new Api(502, "the machine said something that is not an answer: " + line);
                int thisCode;
                try {
                    thisCode = Integer.parseInt(line.substring(0, 3));
                } catch (NumberFormatException e) {
                    throw new Api(502, "the machine said something that is not an answer: " + line);
                }
                if (code != 0 && thisCode != code) throw new Api(502, "the machine changed its answer midway: " + line);
                code = thisCode;
                String rest = line.substring(3);
                if (text.length() > 0) text.append('\n');
                text.append(rest.replaceFirst("^[ -]+", ""));
                // `220-text` is one line of several, ended by `220 text`
                if (!rest.startsWith("-")) return new Reply(code, text.toString());
            }
        }

        void quit() {
            try {
                command("QUIT");
            } catch (Api | IOException ignored) {
                // the conversation is over either way
            }
        }

        @Override
        public void close() {
            closeQuietly(control);
        }

        /** Every design the machine keeps in the target's folder. */
        static List<MachineFile> list(FtpTarget target) throws Api {
            Ftp ftp = connect(target);
            Socket data = null;
            try {
                ftp.binary();
                String dir = directory(target.path);
                data = ftp.passive(target);
                Reply reply = ftp.command("LIST " + dir);
                if (reply.code >= 400) throw new Api(502, "the machine would not list " + dir + " (" + reply.code + ": " + reply.text.trim() + ")");
                byte[] raw = readAll(data);
                closeQuietly(data);
                data = null;
                Reply done = ftp.reply();
                if (done.code >= 400) throw new Api(502, "the machine broke off the listing (" + done.code + ": " + done.text.trim() + ")");
                return parseListing(new String(raw, StandardCharsets.UTF_8));
            } catch (IOException e) {
                throw new Api(502, "the machine stopped sending its file list: " + e.getMessage());
            } finally {
                closeQuietly(data);
                ftp.quit();
                ftp.close();
            }
        }

        /** One design, byte for byte as the machine keeps it. */
        static byte[] read(FtpTarget target, String name) throws Api {
            String remote = remotePath(target.path, name);
            Ftp ftp = connect(target);
            Socket data = null;
            try {
                ftp.binary();
                data = ftp.passive(target);
                Reply reply = ftp.command("RETR " + remote);
                if (reply.code >= 400) throw new Api(502, "the machine would not send " + name + " (" + reply.code + ": " + reply.text.trim() + ")");
                byte[] raw = readAll(data);
                closeQuietly(data);
                data = null;
                Reply done = ftp.reply();
                if (done.code >= 400) throw new Api(502, "the machine broke off " + name + " (" + done.code + ": " + done.text.trim() + ")");
                if (raw.length > MAX_READ) throw new Api(502, name + " is larger than 32 MB");
                return raw;
            } catch (IOException e) {
                throw new Api(502, "the machine stopped sending " + name + ": " + e.getMessage());
            } finally {
                closeQuietly(data);
                ftp.quit();
                ftp.close();
            }
        }

        /** Delete one design from the machine. */
        static void remove(FtpTarget target, String name) throws Api {
            String remote = remotePath(target.path, name);
            Ftp ftp = connect(target);
            try {
                Reply reply = ftp.command("DELE " + remote);
                if (reply.code >= 400) throw new Api(502, "the machine refused to remove " + name + " (" + reply.code + ": " + reply.text.trim() + ")");
            } catch (IOException e) {
                throw new Api(502, "the machine did not answer: " + e.getMessage());
            } finally {
                ftp.quit();
                ftp.close();
            }
        }
    }

    static class Reply {
        final int code;
        final String text;

        Reply(int code, String text) {
            this.code = code;
            this.text = text;
        }
    }

    /** The folder to name on the machine: absolute, so it never reads a folder relative to its start. */
    static String directory(String path) {
        String trimmed = path == null ? "" : path.trim();
        while (trimmed.endsWith("/")) trimmed = trimmed.substring(0, trimmed.length() - 1);
        if (trimmed.isEmpty()) return "/";
        return trimmed.startsWith("/") ? trimmed : "/" + trimmed;
    }

    static String remotePath(String dir, String name) {
        String folder = directory(dir);
        return folder.equals("/") ? "/" + name : folder + "/" + name;
    }

    /** `227 Entering Passive Mode (192,168,2,46,8,1)` → the six numbers. */
    static int[] passiveNumbers(String text) {
        int open = text.indexOf('(');
        if (open < 0) return null;
        int close = text.indexOf(')', open);
        if (close < 0) return null;
        String[] parts = text.substring(open + 1, close).split(",");
        if (parts.length != 6) return null;
        int[] numbers = new int[6];
        for (int i = 0; i < 6; i++) {
            try {
                numbers[i] = Integer.parseInt(parts[i].trim());
            } catch (NumberFormatException e) {
                return null;
            }
        }
        return numbers;
    }

    /** The files of a listing, from either form a machine's server prints. */
    static List<MachineFile> parseListing(String text) {
        List<MachineFile> out = new ArrayList<>();
        for (String line : text.split("\r?\n")) {
            MachineFile file = parseLine(line);
            if (file == null) continue;
            if (file.name.isEmpty() || file.name.equals(".") || file.name.equals("..")) continue;
            out.add(file);
        }
        return out;
    }

    static MachineFile parseLine(String line) {
        String text = trimEnd(line);
        if (text.isEmpty() || text.startsWith("total ")) return null;
        MachineFile file = parseUnix(text);
        return file != null ? file : parseDos(text);
    }

    /** `-rw-r--r-- 1 owner group 1234 Jan  1 12:00 badge.dst` */
    static MachineFile parseUnix(String line) {
        if (line.length() < 11) return null;
        char first = line.charAt(0);
        if (first != '-' && first != 'd' && first != 'l') return null;
        for (int i = 1; i < 10; i++) {
            if ("rwxstST-".indexOf(line.charAt(i)) < 0) return null;
        }
        String[] parts = line.trim().split("\\s+");
        if (parts.length < 8) return null;
        String perms = parts[0];
        long size;
        try {
            size = Long.parseLong(parts[4]);
        } catch (NumberFormatException e) {
            size = 0;
        }
        String month = parts[5];
        String day = parts[6];
        String time = parts[7];
        StringBuilder name = new StringBuilder();
        for (int i = 8; i < parts.length; i++) {
            if (name.length() > 0) name.append(' ');
            name.append(parts[i]);
        }
        String text = name.toString();
        // a link prints the file it points at after an arrow, which is not its name
        int arrow = text.indexOf(" -> ");
        if (arrow >= 0) text = text.substring(0, arrow);
        while (text.endsWith("/")) text = text.substring(0, text.length() - 1);
        while (text.endsWith(" ")) text = text.substring(0, text.length() - 1);
        if (text.isEmpty()) return null;
        MachineFile file = new MachineFile();
        file.name = text;
        file.size = size;
        file.modified = month + " " + day + " " + time;
        file.isDir = perms.startsWith("d");
        return file;
    }

    /** `01-01-25  12:00PM       <DIR>          designs` */
    static MachineFile parseDos(String line) {
        String[] parts = line.trim().split("\\s+");
        if (parts.length < 3) return null;
        String date = parts[0];
        String time = parts[1];
        if (!date.contains("-") && !date.contains("/")) return null;
        for (int at = 2; at < parts.length; at++) {
            if (parts[at].equalsIgnoreCase("<DIR>")) {
                if (at + 1 >= parts.length) return null;
                MachineFile dir = new MachineFile();
                dir.name = join(parts, at + 1);
                dir.size = 0;
                dir.modified = date + " " + time;
                dir.isDir = true;
                return dir;
            }
        }
        long size;
        try {
            size = Long.parseLong(parts[2]);
        } catch (NumberFormatException e) {
            return null;
        }
        if (parts.length < 4) return null;
        MachineFile file = new MachineFile();
        file.name = join(parts, 3);
        file.size = size;
        file.modified = date + " " + time;
        file.isDir = false;
        return file;
    }

    static String join(String[] parts, int from) {
        StringBuilder out = new StringBuilder();
        for (int i = from; i < parts.length; i++) {
            if (out.length() > 0) out.append(' ');
            out.append(parts[i]);
        }
        return out.toString();
    }

    static String trimEnd(String text) {
        int end = text.length();
        while (end > 0 && Character.isWhitespace(text.charAt(end - 1))) end--;
        return text.substring(0, end);
    }

    /** Everything the connection sends, up to the limit. */
    static byte[] readAll(Socket socket) throws IOException, Api {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        InputStream in = socket.getInputStream();
        byte[] chunk = new byte[64 * 1024];
        int read;
        while ((read = in.read(chunk)) > 0) {
            out.write(chunk, 0, read);
            if (out.size() > MAX_READ + 1) throw new Api(502, "the machine sent more than 32 MB");
        }
        return out.toByteArray();
    }

    // ------------------------------------------------------------------- EMB

    /** The protocol the machine speaks on TCP 222: a 50-byte header, then the payload. */
    static class Emb {
        static final int PORT = 222;
        static final int HEADER = 50;
        static final int BLOCK = 1024;
        static final int NAME_FIELD = 16;
        static final int OP_HELLO = 0x000c;
        static final int OP_LIST = 0x0008;
        static final int OP_LIST_REPLY = 0x0009;
        static final int OP_BLOCK = 0x0000;
        static final int OP_BLOCK_ACK = 0x0004;
        static final int CONNECT = 6000;

        /** A 50-byte request header: opcode, length at 6, index at 8, name at 13, extra at 29, txn at 32. */
        static byte[] header(int opcode, int length, int index, String name, int extra, int txn) {
            byte[] out = new byte[HEADER];
            out[0] = (byte) (opcode >> 8);
            out[1] = (byte) opcode;
            out[6] = (byte) (length >> 8);
            out[7] = (byte) length;
            out[8] = (byte) (index >> 24);
            out[9] = (byte) (index >> 16);
            out[10] = (byte) (index >> 8);
            out[11] = (byte) index;
            out[12] = (byte) (name.isEmpty() ? 0 : 1);
            byte[] bytes = name.replace(".", "").getBytes(StandardCharsets.US_ASCII);
            int copy = Math.min(bytes.length, NAME_FIELD);
            System.arraycopy(bytes, 0, out, 13, copy);
            out[29] = (byte) extra;
            out[32] = (byte) txn;
            return out;
        }

        /** The header of a command with nothing but its opcode and transaction byte. */
        static byte[] simple(int opcode, int txn) {
            byte[] out = new byte[HEADER];
            out[0] = (byte) (opcode >> 8);
            out[1] = (byte) opcode;
            out[12] = 1;
            out[32] = (byte) txn;
            return out;
        }

        static Socket connect(String ip) throws Api {
            Socket socket = new Socket();
            try {
                socket.connect(new InetSocketAddress(InetAddress.getByName(ip), PORT), CONNECT);
                socket.setSoTimeout(IO_TIMEOUT);
                return socket;
            } catch (IOException e) {
                closeQuietly(socket);
                throw new Api(502, "cannot reach " + ip + ":" + PORT + ": " + e.getMessage());
            }
        }

        /** Read one header, then as many more bytes as its length field asks for. */
        static byte[] reply(Socket socket) throws Api {
            byte[] head = readExactly(socket, HEADER);
            int length = ((head[6] & 0xff) << 8) | (head[7] & 0xff);
            byte[] out = new byte[HEADER + length];
            System.arraycopy(head, 0, out, 0, HEADER);
            if (length > 0) {
                byte[] body = readExactly(socket, length);
                System.arraycopy(body, 0, out, HEADER, length);
            }
            return out;
        }

        static byte[] readExactly(Socket socket, int count) throws Api {
            byte[] out = new byte[count];
            int at = 0;
            try {
                while (at < count) {
                    int read = socket.getInputStream().read(out, at, count - at);
                    if (read < 0) throw new Api(502, "the machine stopped after " + at + " bytes");
                    at += read;
                }
            } catch (IOException e) {
                throw new Api(502, "the machine did not answer: " + e.getMessage());
            }
            return out;
        }

        /** Every design the machine has stored. */
        static List<Design> list(String ip) throws Api {
            Socket socket = connect(ip);
            try {
                OutputStream out = socket.getOutputStream();
                out.write(simple(OP_HELLO, 1));
                out.write(simple(OP_LIST, 2));
                out.flush();
                byte[] answer = reply(socket);
                int opcode = ((answer[0] & 0xff) << 8) | (answer[1] & 0xff);
                if (opcode != OP_LIST_REPLY) throw new Api(502, String.format("the machine answered 0x%04x instead of its design list", opcode));
                return parseListing(answer);
            } catch (IOException e) {
                throw new Api(502, "the machine did not take the request: " + e.getMessage());
            } finally {
                closeQuietly(socket);
            }
        }

        /** The entries of a `0x0009` answer: 20 bytes each, a 16-byte name and a 16-bit size. */
        static List<Design> parseListing(byte[] answer) {
            List<Design> out = new ArrayList<>();
            if (answer.length < HEADER + 2) return out;
            int count = answer[14] & 0xff;
            for (int slot = 0; slot < count; slot++) {
                int start = HEADER + slot * 20;
                if (start + 20 > answer.length) break;
                StringBuilder name = new StringBuilder();
                for (int i = 0; i < 16; i++) {
                    byte b = answer[start + i];
                    if (b == 0) break;
                    name.append((char) (b & 0xff));
                }
                String text = name.toString().trim();
                if (text.isEmpty()) continue;
                int size = ((answer[start + 16] & 0xff) << 8) | (answer[start + 17] & 0xff);
                Design design = new Design();
                design.name = text;
                design.index = slot;
                design.size = size;
                out.add(design);
            }
            return out;
        }

        /** Send one design, in 1 KiB blocks, each block its own connection. */
        static int send(String ip, String name, byte[] bytes) throws Api {
            if (bytes.length == 0) throw new Api(400, "the design has no bytes to send");
            if (bytes.length > 65535) throw new Api(502, bytes.length + " bytes is more than this machine takes in one design");
            int blocks = (bytes.length + BLOCK - 1) / BLOCK;
            int txn = 0x2a;
            for (int n = 0; n < blocks; n++) {
                int from = n * BLOCK;
                int to = Math.min(bytes.length, from + BLOCK);
                byte[] chunk = Arrays.copyOfRange(bytes, from, to);
                int index = n + 1;
                byte[] frame = header(OP_BLOCK, bytes.length, index, name, 0x04, txn);
                Socket socket = connect(ip);
                try {
                    OutputStream out = socket.getOutputStream();
                    out.write(frame);
                    out.write(chunk);
                    out.flush();
                    byte[] answer = reply(socket);
                    int opcode = ((answer[0] & 0xff) << 8) | (answer[1] & 0xff);
                    int got = ((answer[8] & 0xff) << 24) | ((answer[9] & 0xff) << 16) | ((answer[10] & 0xff) << 8) | (answer[11] & 0xff);
                    if (opcode != OP_BLOCK_ACK || got != index) {
                        throw new Api(502, String.format("the machine refused block %d of %d (it answered 0x%04x)", index, blocks, opcode));
                    }
                } catch (IOException e) {
                    throw new Api(502, "the machine stopped taking the design at block " + index + ": " + e.getMessage());
                } finally {
                    closeQuietly(socket);
                }
                txn = (txn + 1) & 0xff;
            }
            return blocks;
        }

        /** The name a design goes on under when the machine already holds one like it. */
        static String uniqueName(List<Design> existing, String wanted) {
            String[] parts = splitName(wanted);
            String stem = parts[0];
            String ext = parts[1];
            Set<String> taken = new HashSet<>();
            for (Design design : existing) taken.add(field(design.name));
            int room = Math.max(0, NAME_FIELD - ext.length());
            String full = ext.isEmpty() ? stem : stem + "." + ext;
            for (int attempt = 1; attempt <= 9999; attempt++) {
                String name = full;
                if (attempt > 1) {
                    String suffix = "_" + attempt;
                    int keep = Math.max(1, room - suffix.length());
                    String base = stem.substring(0, Math.min(keep, stem.length()));
                    name = ext.isEmpty() ? base + suffix : base + suffix + "." + ext;
                }
                if (!taken.contains(field(name))) return name;
            }
            return full;
        }

        static Sent sendUnique(String ip, String name, byte[] bytes) throws Api {
            List<Design> designs = list(ip);
            String chosen = uniqueName(designs, name);
            boolean renamed = !field(chosen).equals(field(name));
            int blocks = send(ip, chosen, bytes);
            Sent sent = new Sent();
            sent.name = chosen;
            sent.blocks = blocks;
            sent.renamed = renamed;
            return sent;
        }

        /** `C:\x\badge.dst` is the caller's business: only the stem and extension count. */
        static String[] splitName(String name) {
            String text = name == null ? "" : name.trim();
            int slash = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'));
            if (slash >= 0) text = text.substring(slash + 1).trim();
            int dot = text.lastIndexOf('.');
            if (dot > 0 && dot < text.length() - 1) return new String[] { text.substring(0, dot), text.substring(dot + 1) };
            return new String[] { text, "" };
        }

        /** How a machine name is compared: the dot it drops, the case it stores, stray spaces. */
        static String normalize(String name) {
            StringBuilder out = new StringBuilder();
            for (char c : name.toCharArray()) {
                if (c == '.' || Character.isWhitespace(c)) continue;
                out.append(Character.toLowerCase(c));
            }
            return out.toString();
        }

        /** The name as the machine stores it: no dot, sixteen characters at most. */
        static String field(String name) {
            String text = normalize(name);
            return text.substring(0, Math.min(NAME_FIELD, text.length()));
        }
    }

    static class Design {
        String name;
        int index;
        int size;
    }

    static class Sent {
        String name;
        int blocks;
        boolean renamed;
    }
}

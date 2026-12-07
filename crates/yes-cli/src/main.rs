//! yes command line: batch conversion, stats, auto-digitizing and
//! order optimisation using the same engine as the editor.
//!
//! ```text
//! yes convert design.svg design.dst        # Ink/Stitch SVG → DST
//! yes convert logo.pes logo.yes            # machine file → editable project
//! yes info design.svg                       # stitch count, colours, time, thread
//! yes digitize photo.png out.dst --colors 6 --width 90
//! yes optimize in.svg out.dst               # fewer colour changes & jumps
//! ```

use std::io::Write;
use std::path::Path;
use std::process::ExitCode;

use yes_core::{io, optimize, Document, Engine};

/// `println!` that stops quietly when the reader goes away (`yes_formats | head`)
/// instead of panicking on the closed pipe.
macro_rules! out {
    ($($arg:tt)*) => {
        if let Err(e) = writeln!(std::io::stdout(), $($arg)*) {
            if e.kind() == std::io::ErrorKind::BrokenPipe {
                std::process::exit(0);
            }
            return Err(e.to_string());
        }
    };
}

fn ext(p: &str) -> String {
    Path::new(p).extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase()
}

fn load(path: &str) -> Result<Document, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("{path}: {e}"))?;
    io::import(&bytes, Some(path))
}

fn save(doc: &Document, engine: &mut Engine, path: &str) -> Result<(), String> {
    let format = ext(path);
    // The same machine formats as the editor, plus editable projects; imports
    // can be any format.
    if !writes(&format) {
        return Err(format!("the command-line tool cannot write .{format}; it writes DST, PES, PEC, JEF, EXP, VP3, XXX, U01, TBF and SEW, or .yes projects"));
    }
    let bytes = io::export(doc, engine, &format)?;
    std::fs::write(path, bytes).map_err(|e| format!("{path}: {e}"))
}

/// The files this tool may write: a machine file or an editable .yes project.
fn writes(format: &str) -> bool {
    io::can_write(format)
}

fn flag(args: &[String], name: &str) -> Option<String> {
    args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned()
}

fn info(doc: &Document, engine: &mut Engine) -> Result<(), String> {
    let plan = engine.plan(doc);
    let m = &doc.machine;
    let s = plan.stats(m.spm, m.trim_seconds, m.color_change_seconds);
    out!("Design      {}", doc.name);
    out!("Objects     {}", doc.objects.len());
    out!("Size        {:.1} × {:.1} mm", s.width, s.height);
    out!("Stitches    {}", s.stitches);
    out!("Colours     {} ({} changes)", plan.threads.len(), s.color_changes);
    out!("Trims       {}   Jumps {}", s.trims, s.jumps);
    out!("Thread      {:.1} m top + {:.1} m bobbin", s.thread_m, s.bobbin_m);
    out!("Run time    {}m {:02}s @ {} spm", (s.seconds / 60.0) as u32, (s.seconds % 60.0) as u32, m.spm);
    let q = yes_core::quality::stitch_quality(doc, &plan);
    out!("Quality     {} short stitches, {} needle drops on an earlier hole ({} of them travel)", q.short, q.rehits, q.travel_rehits);
    match q.hot_spots.first() {
        Some(h) => out!(
            "            {}{} spots over {:.0} holes/mm², the worst {:.0} at ({:.1}, {:.1})",
            q.hot_spots.len(),
            if q.hot_spots.len() >= 20 { "+" } else { "" },
            q.hole_limit,
            h.per_mm2,
            h.at[0],
            h.at[1]
        ),
        None => out!("            no spot over {:.0} holes/mm²", q.hole_limit),
    }
    for (i, t) in plan.threads.iter().enumerate() {
        out!(
            "  {:>2}. {:<20} {}  {:>6} st  {:.1} m",
            i + 1,
            t.name,
            t.color,
            s.stitches_per_color.get(i).unwrap_or(&0),
            s.thread_per_color_m.get(i).unwrap_or(&0.0)
        );
    }
    Ok(())
}

fn run(args: Vec<String>) -> Result<(), String> {
    let mut engine = Engine::new();
    match args.first().map(String::as_str) {
        Some("convert") if args.len() >= 3 => {
            let doc = load(&args[1])?;
            save(&doc, &mut engine, &args[2])?;
            out!("wrote {}", args[2]);
        }
        Some("info") if args.len() >= 2 => {
            let doc = load(&args[1])?;
            info(&doc, &mut engine)?;
        }
        Some("optimize") if args.len() >= 3 => {
            let mut doc = load(&args[1])?;
            let r = optimize::optimize(&doc, &mut engine, &optimize::OptimizeOptions::for_fabric(doc.fabric));
            optimize::apply(&mut doc, &r);
            out!(
                "colour changes {} → {}, trims {} → {}, jumps {:.0} → {:.0} mm",
                r.color_changes_before,
                r.color_changes_after,
                r.trims_before,
                r.trims_after,
                r.travel_before_mm,
                r.travel_after_mm
            );
            save(&doc, &mut engine, &args[2])?;
        }
        Some("digitize") if args.len() >= 3 => {
            let bytes = std::fs::read(&args[1]).map_err(|e| e.to_string())?;
            let mut opts = yes_core::digitize::DigitizeOptions::default();
            if let Some(c) = flag(&args, "--colors") {
                opts.colors = c.parse().map_err(|_| "--colors expects a number")?;
            }
            if let Some(w) = flag(&args, "--width") {
                opts.width_mm = w.parse().map_err(|_| "--width expects mm")?;
            }
            let r = yes_core::digitize::digitize_image(&bytes, &opts)?;
            let mut doc = Document { name: "Digitized".into(), threads: r.threads, objects: r.objects, ..Document::default() };
            let b = doc.bounds();
            doc.hoop.width = (b.max_x + 10.0).ceil().max(50.0);
            doc.hoop.height = (b.max_y + 10.0).ceil().max(50.0);
            save(&doc, &mut engine, &args[2])?;
            info(&doc, &mut engine)?;
        }
        Some("formats") => {
            for f in io::formats() {
                // The tool reads every supported format and writes the machine formats (or a .yes project).
                out!("{:<12} {:<28} {}{}", f.extension, f.name, if f.can_read { "read " } else { "     " }, if writes(&f.extension) { "write" } else { "" });
            }
        }
        _ => {
            eprintln!(
                "yes{}\n\nUSAGE:\n  yes convert <in> <out>\n  yes info <file>\n  yes optimize <in> <out>\n  yes digitize <image> <out> [--colors N] [--width MM]\n  yes formats",
                env!("CARGO_PKG_VERSION")
            );
            return Err(String::new());
        }
    }
    Ok(())
}

fn main() -> ExitCode {
    match run(std::env::args().skip(1).collect()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            if !e.is_empty() {
                eprintln!("error: {e}");
            }
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn writes_machine_formats_and_projects() {
        for ext in ["dst", "pes", "pec", "jef", "exp", "vp3", "xxx", "u01", "tbf", "sew", "yes"] {
            assert!(super::writes(ext), ".{ext} is a design export");
        }
        for other in ["json", "svg", "threadlist", "png", "hus", "csv"] {
            assert!(!super::writes(other), ".{other} must stay import-only");
        }
    }
}

# Command line

Yes includes a small command-line tool, `yes`, that uses the same stitch engine as the editor. It's handy for converting a folder of files, checking designs in a script, or digitizing in bulk.

## Install

Build it from the repository (see [Building from source](Building-from-Source.md)):

```bash
cargo build -p yes-cli --release
# the program is target/release/yes
```

Or run it straight through Cargo: `cargo run -p yes-cli -- <command>`.

## Commands

```text
yes convert <in> <out>
yes info <file>
yes optimize <in> <out>
yes digitize <image> <out> [--colors N] [--width MM]
yes formats
```

The input file extension decides the format when reading. Output is **DST** (the default), PES, PEC, JEF, EXP, VP3, XXX, U01, TBF or SEW for a machine file, or `.yes` for an editable project — the same formats the editor writes. Other formats are import-only. The tool refuses an output extension it does not write instead of silently producing a file the app can no longer export.

### convert

Converts anything Yes reads into a machine file or a `.yes` project. For example:

```bash
yes convert design.svg design.dst       # Ink/Stitch SVG → DST
yes convert logo.pes logo.jef           # Brother PES → Janome JEF
yes convert badge.yes badge.pes         # editable project → Brother PES
yes convert logo.dst logo.yes           # machine file → editable project
```

### info

Prints the size, stitch count, colours, trims, jumps, thread use and running time, then the stitch quality: short stitches, needle drops on a hole the same object made before, and the spots where the needle goes down more often than the fabric takes (the same checks as **Issues** in the app):

```text
$ yes info cactus.svg
Design      cactus
Objects     14
Size        211.7 × 211.7 mm
Stitches    111958
Colours     14 (13 changes)
Trims       1   Jumps 14
Thread      613.1 m top + 398.5 m bobbin
Run time    142m 39s @ 800 spm
Quality     2635 short stitches, 949 needle drops on an earlier hole (21 of them travel)
            20+ spots over 17 holes/mm², the worst 29 at (113.2, 52.1)
   1. Snow                 #ffffff   61610 st  337.5 m
   2. Cream                #ffe3a3   28037 st  153.0 m
   …
```

`info` reads every format; the output restriction only applies to writing. On a PES file the thread names are Brother's, because that is how the file stores them.

> **Where did my colours go?** DST stores only the stitches and the colour changes, not the thread colours. `info` on a DST file shows placeholder colours. The `.yes` project keeps the real threads, and the app's print job sheet lists them for the operator. The app does not write a separate thread file.

### optimize

Reorders the objects for fewer colour changes and less travel, without changing which object sits on top, then saves the result as a DST (or a `.yes` project). It takes every step that **Optimise** takes in the app by default, centre out on caps and stretchy fabrics included (see [Production tools](Production-Tools.md#optimise)):

```text
$ yes optimize cactus.svg cactus-optimised.dst
colour changes 13 → 11, trims 1 → 3, jumps 572 → 608 mm
```

Colour changes cost far more time than a few centimetres of travel, so the optimiser trades one for the other when it has to.

### digitize

Auto-digitizes a picture with the default settings and writes a DST:

```text
$ yes digitize cactus.png cactus.dst --colors 6 --width 80
Design      Digitized
Objects     11
Size        60.4 × 68.6 mm
Stitches    10439
Colours     7 (6 changes)
…
```

- `--colors N` sets the number of thread colours to reduce the picture to.
- `--width MM` sets the width of the result in millimetres.

The hoop is sized to fit the design. For presets, line art, AI helpers or cross stitch, use the digitizer in the editor ([Auto-digitize](Auto-Digitize.md)).

### formats

Lists every format, with whether it can be read, written, or both. The tool writes DST, PES, PEC, JEF, EXP, VP3, XXX, U01, TBF, SEW and `.yes` projects; the other machine formats show **read** only:

```text
$ yes formats
dst          Tajima Embroidery Format     read write
pes          Brother Embroidery Format    read
jef          Janome Embroidery Format     read
…
```

## Batch example

Convert every PES file in a folder to DST:

```bash
for f in *.pes; do yes convert "$f" "${f%.pes}.dst"; done
```

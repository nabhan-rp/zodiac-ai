# mybrain — Knowledge Base & AI Enhancement Pack (Domain: 12 Zodiak)

Struktur ini dirancang agar langsung bisa dipakai untuk **RAG (Retrieval-Augmented Generation)**, **System Prompt / Custom Instructions**, **Context Injection** di IDE/AI Agent, maupun **Tool-Calling Runtime**.

## Peta File yang Sudah Diisi

- `star_sign/` — 12 file Markdown lengkap (`ARIES.md` s.d. `PISCES.md`) dengan **YAML Frontmatter** agar mudah diindeks oleh vector DB atau parser Markdown.
- `astrology/` — Referensi teknis: geometri 360° & aspek, mekanika *birth chart* / dekan / mitos *cusp*, serta presesi ekuinoks (Tropis vs. Sidereal Lahiri).
- `relationships/` — Pola 144 pasangan zodiak dan decoder sinyal ramah vs. ketertarikan nyata.
- `communications/` — Gaya komunikasi & filter memori per elemen/zodiak.
- `profesional/` — Arketipe gaya kerja tim + batasan etis profesional.
- `logos/iq/` — Evaluasi empiris ilmiah (1949–2024) & bias kognitif (Efek Forer, bias konfirmasi).
- `pathos/eq/` — Refleksi arketipal Jungian & psikologi koping.
- `ethos/sq/` — Guardrail etis anti-determinisme.
- `custom_instructions/` — System prompt siap pakai (`astrology_balanced_analyst.md`).
- `persona/` — Definisi persona `Symbolic-Rational Advisor`.
- `skill/` & `runtime/` — Spesifikasi skill + skrip Python siap jalan (`aspect_calculator.py`) tanpa dependensi eksternal.
- `rag/datasets/` — Dataset terstruktur (`zodiac_12_signs.json`, `zodiac_aspects_144_matrix.csv`, `scientific_studies_astrology.json`).

## Cara Pakai Cepat di Linux
```bash
# Ekstrak langsung ke direktori playground
unzip mybrain_astrology_ai_pack.zip -d /media/nabhanrp/ARCH_MAIN/home/nabhanrp/playground/

# Uji skrip runtime kalkulator aspek & konversi Sidereal
python3 /media/nabhanrp/ARCH_MAIN/home/nabhanrp/playground/mybrain/runtime/aspect_calculator.py
```

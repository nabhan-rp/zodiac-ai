---
id: skill_zodiac_aspect_calculator
type: ai_skill
runtime_script: ../runtime/aspect_calculator.py
---

# Skill: Zodiac Aspect & Sidereal Converter

## Tujuan
Menghitung bujur ekliptika absolut, jarak sudut terpendek antar dua posisi planet, nama aspek, *orb*, dekan 10°, serta konversi dari Zodiak Tropis ke Sidereal (Lahiri Ayanamsa).

## Input yang Dibutuhkan
- Posisi Planet A: `(sign_name, degree_in_sign)` mis. `("Aries", 27.0)`
- Posisi Planet B: `(sign_name, degree_in_sign)` mis. `("Scorpio", 4.0)`
- Opsional: `year` untuk konversi Lahiri Ayanamsa (default: `2026`).

## Eksekusi Runtime
Jalankan `python3 mybrain/runtime/aspect_calculator.py` atau impor fungsinya langsung di agen/workflow Python.

#!/usr/bin/env python3
"""
Utility runtime untuk perhitungan geometri zodiak:
- Konversi (Sign, Degree) -> Bujur Absolut (0° - 360°)
- Perhitungan sudut terpendek, aspek utama/minor, dan orb
- Identifikasi Dekan 10° (Triplisitas Modern)
- Konversi Tropis -> Sidereal (Lahiri Ayanamsa)
"""

SIGN_ORDER = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagitarius", "Capricorn", "Aquarius", "Pisces"
]

SIGN_ELEMENTS = {
    "Aries": "Api", "Leo": "Api", "Sagitarius": "Api",
    "Taurus": "Tanah", "Virgo": "Tanah", "Capricorn": "Tanah",
    "Gemini": "Udara", "Libra": "Udara", "Aquarius": "Udara",
    "Cancer": "Air", "Scorpio": "Air", "Pisces": "Air",
}

ASPECTS = [
    ("Conjunction", 0, 8.0),
    ("Semi-sextile", 30, 2.0),
    ("Sextile", 60, 5.0),
    ("Square", 90, 7.0),
    ("Trine", 120, 7.0),
    ("Quincunx", 150, 3.0),
    ("Opposition", 180, 8.0),
]


def to_absolute_longitude(sign: str, degree: float) -> float:
    if sign not in SIGN_ORDER:
        raise ValueError(f"Sign tidak dikenal: {sign}. Pilihan: {SIGN_ORDER}")
    if not (0.0 <= degree < 30.0):
        raise ValueError("Derajat dalam zodiak harus antara 0.0 hingga < 30.0")
    return SIGN_ORDER.index(sign) * 30.0 + degree


def from_absolute_longitude(lon: float) -> tuple[str, float]:
    lon = lon % 360.0
    idx = int(lon // 30)
    deg = round(lon % 30.0, 4)
    return SIGN_ORDER[idx], deg


def shortest_angle(lon1: float, lon2: float) -> float:
    diff = abs(lon1 - lon2) % 360.0
    return min(diff, 360.0 - diff)


def detect_aspect(lon1: float, lon2: float) -> dict:
    angle = shortest_angle(lon1, lon2)
    best_match = None
    for name, exact, max_orb in ASPECTS:
        orb = abs(angle - exact)
        if orb <= max_orb:
            if best_match is None or orb < best_match["orb"]:
                best_match = {
                    "aspect": name,
                    "exact_angle": exact,
                    "actual_angle": round(angle, 4),
                    "orb": round(orb, 4),
                }
    if best_match is None:
        return {
            "aspect": "No Major/Key Aspect",
            "exact_angle": None,
            "actual_angle": round(angle, 4),
            "orb": None,
        }
    return best_match


def get_decan(sign: str, degree: float) -> dict:
    idx = SIGN_ORDER.index(sign)
    decan_num = int(degree // 10) + 1  # 1, 2, or 3
    sub_sign = SIGN_ORDER[(idx + (decan_num - 1) * 4) % 12]
    return {
        "sign": sign,
        "decan": decan_num,
        "sub_sign": sub_sign,
        "element": SIGN_ELEMENTS[sign],
    }


def lahiri_ayanamsa(year: float = 2026.0) -> float:
    """Aproksimasi linear Lahiri Ayanamsa dalam derajat desimal (akurat ~1 arcsec untuk 1900-2050)."""
    base_2000 = 23.0 + 51.0 / 60.0 + 25.5 / 3600.0
    rate_deg_per_year = 50.29 / 3600.0
    return base_2000 + rate_deg_per_year * (year - 2000.0)


def tropical_to_sidereal(sign: str, degree: float, year: float = 2026.0) -> dict:
    trop_lon = to_absolute_longitude(sign, degree)
    ayanamsa = lahiri_ayanamsa(year)
    sid_lon = (trop_lon - ayanamsa) % 360.0
    sid_sign, sid_deg = from_absolute_longitude(sid_lon)
    return {
        "tropical": f"{degree:.2f}° {sign} (abs {trop_lon:.2f}°)",
        "ayanamsa_deg": round(ayanamsa, 4),
        "sidereal": f"{sid_deg:.2f}° {sid_sign} (abs {sid_lon:.2f}°)",
    }


if __name__ == "__main__":
    print("=== Demo 1: Out-of-Sign Aries 27° vs Scorpio 4° ===")
    l1 = to_absolute_longitude("Aries", 27.0)
    l2 = to_absolute_longitude("Scorpio", 4.0)
    print(detect_aspect(l1, l2))

    print("\n=== Demo 2: Out-of-Sign Pisces 28° vs Cancer 1° ===")
    l3 = to_absolute_longitude("Pisces", 28.0)
    l4 = to_absolute_longitude("Cancer", 1.0)
    print(detect_aspect(l3, l4))

    print("\n=== Demo 3: Konversi Tropis -> Sidereal (15.5° Leo, 2026) ===")
    print(tropical_to_sidereal("Leo", 15.5, 2026.0))

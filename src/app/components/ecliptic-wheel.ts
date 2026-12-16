import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AspectCalculationResult, SIGNS_META } from '../../lib/astrology-engine';

interface WheelSector {
  name: string;
  shortCode: string;
  startDeg: number;
  element: string;
  fill: string;
  pathD: string;
  codeX: number;
  codeY: number;
  degX: number;
  degY: number;
  tickLines: { x1: number; y1: number; x2: number; y2: number }[];
}

function polarToCartesian(cx: number, cy: number, r: number, eclipticDeg: number): { x: number; y: number } {
  const rad = ((180 - eclipticDeg) * Math.PI) / 180;
  return {
    x: Number((cx + r * Math.cos(rad)).toFixed(2)),
    y: Number((cy + r * Math.sin(rad)).toFixed(2)),
  };
}

function describeAnnularSector(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number,
): string {
  const p1 = polarToCartesian(cx, cy, rOuter, startDeg);
  const p2 = polarToCartesian(cx, cy, rOuter, endDeg);
  const p3 = polarToCartesian(cx, cy, rInner, endDeg);
  const p4 = polarToCartesian(cx, cy, rInner, startDeg);
  return [
    `M ${p1.x} ${p1.y}`,
    `A ${rOuter} ${rOuter} 0 0 0 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${rInner} ${rInner} 0 0 1 ${p4.x} ${p4.y}`,
    'Z',
  ].join(' ');
}

const ELEMENT_FILLS: Record<string, string> = {
  Api: '#FEF2F2',
  Tanah: '#F0FDF4',
  Udara: '#EFF6FF',
  Air: '#F0F9FF',
};

@Component({
  selector: 'app-ecliptic-wheel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="flex flex-col items-center w-full">
      <svg
        viewBox="0 0 360 360"
        class="w-full max-w-[340px] h-auto select-none"
        role="img"
        [attr.aria-label]="ariaSummary()"
      >
        <!-- Outer precision ring -->
        <circle cx="180" cy="180" r="168" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />

        <!-- 12 Zodiac 30° sectors + 10° decan tick marks (monochrome astronomical typography) -->
        @for (sec of sectors; track sec.name) {
          <path
            [attr.d]="sec.pathD"
            [attr.fill]="sec.fill"
            stroke="#CBD5E1"
            stroke-width="1"
          />
          @for (tick of sec.tickLines; track $index) {
            <line
              [attr.x1]="tick.x1"
              [attr.y1]="tick.y1"
              [attr.x2]="tick.x2"
              [attr.y2]="tick.y2"
              stroke="#94A3B8"
              stroke-width="0.9"
            />
          }
          <text
            [attr.x]="sec.codeX"
            [attr.y]="sec.codeY"
            text-anchor="middle"
            dominant-baseline="central"
            class="fill-slate-900 text-[10.5px] font-semibold tracking-tight"
          >
            {{ sec.shortCode }}
          </text>
          <text
            [attr.x]="sec.degX"
            [attr.y]="sec.degY"
            text-anchor="middle"
            dominant-baseline="central"
            class="fill-slate-500 font-mono text-[8px] tabular-nums"
          >
            {{ sec.startDeg }}°
          </text>
        }

        <!-- Inner coordinate circle -->
        <circle cx="180" cy="180" r="118" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1" />
        <circle cx="180" cy="180" r="78" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1" stroke-dasharray="3 3" />

        <!-- Radial vectors to point A & point B -->
        <line
          x1="180"
          y1="180"
          [attr.x2]="pt1().x"
          [attr.y2]="pt1().y"
          stroke="#1D4ED8"
          stroke-width="1.2"
          stroke-dasharray="3 2"
          opacity="0.55"
        />
        <line
          x1="180"
          y1="180"
          [attr.x2]="pt2().x"
          [attr.y2]="pt2().y"
          stroke="#B45309"
          stroke-width="1.2"
          stroke-dasharray="3 2"
          opacity="0.55"
        />

        <!-- Chord connecting the two ecliptic points (sits cleanly behind center medallion) -->
        <line
          [attr.x1]="pt1().x"
          [attr.y1]="pt1().y"
          [attr.x2]="pt2().x"
          [attr.y2]="pt2().y"
          [attr.stroke]="chordColor()"
          stroke-width="2.4"
        />

        <!-- Point A Marker -->
        <circle [attr.cx]="pt1().x" [attr.cy]="pt1().y" r="6" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="2" />
        <text
          [attr.x]="pt1Label().x"
          [attr.y]="pt1Label().y"
          text-anchor="middle"
          dominant-baseline="central"
          class="fill-blue-800 text-[10px] font-mono font-semibold"
        >
          A
        </text>

        <!-- Point B Marker -->
        <circle [attr.cx]="pt2().x" [attr.cy]="pt2().y" r="6" fill="#B45309" stroke="#FFFFFF" stroke-width="2" />
        <text
          [attr.x]="pt2Label().x"
          [attr.y]="pt2Label().y"
          text-anchor="middle"
          dominant-baseline="central"
          class="fill-amber-800 text-[10px] font-mono font-semibold"
        >
          B
        </text>

        <!-- Opaque center medallion so chord never cuts across angle readout -->
        <circle cx="180" cy="180" r="46" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />

        <!-- Center angle readout -->
        <text
          x="180"
          y="170"
          text-anchor="middle"
          class="fill-slate-950 font-mono text-[18px] font-semibold tabular-nums"
        >
          {{ aspectResult().actualAngle.toFixed(1) }}°
        </text>
        <text
          x="180"
          y="188"
          text-anchor="middle"
          class="fill-slate-700 text-[10px] font-medium"
        >
          {{ aspectResult().aspectLabelId }}
        </text>
        @if (aspectResult().orb !== null) {
          <text
            x="180"
            y="202"
            text-anchor="middle"
            class="fill-slate-500 font-mono text-[9.5px] tabular-nums"
          >
            orb {{ aspectResult().orb?.toFixed(1) }}°
          </text>
        }
      </svg>

      <figcaption class="mt-3 w-full grid grid-cols-1 gap-1.5 text-xs text-slate-600 font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="font-semibold text-blue-800">Titik A</span>
          <span>{{ aspectResult().point1.sign }} {{ aspectResult().point1.degree }}° ({{ aspectResult().point1.absoluteLon }}°)</span>
        </div>
        <div class="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-1.5">
          <span class="font-semibold text-amber-800">Titik B</span>
          <span>{{ aspectResult().point2.sign }} {{ aspectResult().point2.degree }}° ({{ aspectResult().point2.absoluteLon }}°)</span>
        </div>
      </figcaption>
    </figure>
  `,
})
export class EclipticWheel {
  readonly aspectResult = input.required<AspectCalculationResult>();

  readonly sectors: WheelSector[] = SIGNS_META.map((s) => {
    const mid = s.startDeg + 15;
    const codePos = polarToCartesian(180, 180, 150, mid);
    const degPos = polarToCartesian(180, 180, 132, mid);
    const tickLines = [10, 20].map((offset) => {
      const pOut = polarToCartesian(180, 180, 124, s.startDeg + offset);
      const pIn = polarToCartesian(180, 180, 118, s.startDeg + offset);
      return { x1: pIn.x, y1: pIn.y, x2: pOut.x, y2: pOut.y };
    });
    return {
      name: s.name,
      shortCode: s.name.slice(0, 3),
      startDeg: s.startDeg,
      element: s.element,
      fill: ELEMENT_FILLS[s.element] ?? '#F8FAFC',
      pathD: describeAnnularSector(180, 180, 118, 168, s.startDeg, s.startDeg + 30),
      codeX: codePos.x,
      codeY: codePos.y,
      degX: degPos.x,
      degY: degPos.y,
      tickLines,
    };
  });

  readonly pt1 = computed(() =>
    polarToCartesian(180, 180, 108, this.aspectResult().point1.absoluteLon),
  );
  readonly pt2 = computed(() =>
    polarToCartesian(180, 180, 108, this.aspectResult().point2.absoluteLon),
  );
  readonly pt1Label = computed(() =>
    polarToCartesian(180, 180, 92, this.aspectResult().point1.absoluteLon),
  );
  readonly pt2Label = computed(() =>
    polarToCartesian(180, 180, 92, this.aspectResult().point2.absoluteLon),
  );

  readonly chordColor = computed(() => {
    const asp = this.aspectResult().aspect;
    if (asp === 'Trine' || asp === 'Sextile') return '#0F766E';
    if (asp === 'Square' || asp === 'Opposition') return '#B91C1C';
    if (asp === 'Conjunction') return '#1D4ED8';
    if (asp === 'Quincunx' || asp === 'Semi-sextile') return '#B45309';
    return '#64748B';
  });

  readonly ariaSummary = computed(() => {
    const r = this.aspectResult();
    return `Roda ekliptika 360 derajat menunjukkan ${r.point1.sign} ${r.point1.degree} derajat dan ${r.point2.sign} ${r.point2.degree} derajat dengan sudut ${r.actualAngle} derajat (${r.aspectLabelId})`;
  });
}

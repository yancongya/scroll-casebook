import { useEffect, useId, useState } from 'react';
import { AgentId, AgentTaskPhase } from '../utils/agentPipeline';

interface AgentCharacterSvgProps {
  agentId: AgentId;
  selected: boolean;
  phase: AgentTaskPhase;
  customName?: string;
  loading?: boolean;
}

export function AgentCharacterSvg({
  agentId,
  selected,
  phase,
  customName,
  loading = false,
}: AgentCharacterSvgProps) {
  const uid = useId().replace(/:/g, '');
  const [frame, setFrame] = useState(0);

  const isBusy =
    loading || (selected && (phase === 'installing' || phase === 'dispatching' || phase === 'running'));

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    if (!selected && !isBusy) {
      setFrame(0);
      return;
    }
    const interval = isBusy ? 180 : 420;
    const id = window.setInterval(() => {
      setFrame((f) => (f + 1) % 4);
    }, interval);
    return () => window.clearInterval(id);
  }, [selected, isBusy]);

  // Subtle stop-motion cel bob & tilt
  const bobY = selected ? (frame === 1 ? -2.2 : frame === 3 ? 1.2 : 0) : 0;
  const actionTilt = isBusy ? (frame % 2 === 0 ? -3 : 3) : selected && frame === 1 ? -1.5 : 0;
  const blink = !isBusy && selected && frame === 3;
  const armWaveDeg = isBusy ? (frame % 2 === 0 ? -24 : 14) : selected ? -8 : 0;

  return (
    <svg
      viewBox="0 0 88 84"
      className="h-16 w-16 sm:h-[72px] sm:w-[74px] overflow-visible select-none"
      aria-hidden="true"
    >
      {/* Subtle Paper Ground Shadow under Character Feet */}
      <ellipse
        cx="44"
        cy="78"
        rx={selected ? 21 : 17}
        ry="3.6"
        fill="#1C1B18"
        opacity={selected ? 0.18 : 0.09}
      />

      {/* Action Speed / Pulse Halo behind Selected or Busy Character */}
      {selected && (
        <g opacity={isBusy ? 0.9 : 0.45}>
          <path
            d="M 16 24 L 10 19 M 72 24 L 78 19"
            stroke="#D94322"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {isBusy && (
            <path
              d="M 12 42 L 5 42 M 76 42 L 83 42"
              stroke="#B45309"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          )}
        </g>
      )}

      <g transform={`translate(0, ${bobY}) rotate(${actionTilt}, 44, 68)`}>
        {/* ================= 1. BOT.DOT (24h Cloud Night-Watch Companion) ================= */}
        {agentId === 'dot' && (
          <g>
            {/* Spring Antenna + Signature Glowing Vermilion Dot */}
            <path
              d="M 44 21 C 41 16, 47 13, 44 8"
              fill="none"
              stroke="#1C1B18"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            {isBusy && (
              <circle
                cx="44"
                cy="7"
                r={frame % 2 === 0 ? 7.5 : 9.5}
                fill="none"
                stroke="#D94322"
                strokeWidth="1.3"
                opacity="0.7"
              />
            )}
            <circle cx="44" cy="7" r="4.5" fill="#D94322" stroke="#1C1B18" strokeWidth="1.8" />

            {/* Stubby Boots */}
            <ellipse cx="35" cy="73" rx="6" ry="3.6" fill="#1C1B18" />
            <ellipse cx="53" cy="73" rx="6" ry="3.6" fill="#1C1B18" />

            {/* Waving Left Arm holding tiny Coffee Mug / Pocket Watch */}
            <g transform={`translate(22, 49) rotate(${armWaveDeg})`}>
              <path
                d="M 0 0 C -7 -2, -10 5, -5 9"
                fill="none"
                stroke="#1C1B18"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              {/* 24h Watch Charm */}
              <circle cx="-8" cy="10" r="4.5" fill="#FFE05B" stroke="#1C1B18" strokeWidth="1.5" />
              <line x1="-8" y1="10" x2="-8" y2="7.5" stroke="#1C1B18" strokeWidth="1.2" />
              <line x1="-8" y1="10" x2="-6" y2="10" stroke="#D94322" strokeWidth="1.2" />
            </g>

            {/* Right Arm */}
            <path
              d="M 66 49 C 72 52, 71 58, 65 59"
              fill="none"
              stroke="#1C1B18"
              strokeWidth="2.6"
              strokeLinecap="round"
            />

            {/* Cozy Pill Body: the optical center used by the opening shot. */}
            <rect data-dot-body
              x="22"
              y="21"
              width="44"
              height="49"
              rx="21"
              fill="#FFFDF8"
              stroke="#1C1B18"
              strokeWidth="2.4"
            />

            {/* Warm Vermilion Night-Watch Scarf */}
            <path
              d="M 23 50 Q 44 57 65 50 L 63 57 Q 44 63 25 57 Z"
              fill="#D94322"
              stroke="#1C1B18"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M 48 55 L 55 66 L 47 67 L 43 56 Z"
              fill="#D94322"
              stroke="#1C1B18"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />

            {/* Slate Visor Screen + Cheerful Eyes */}
            <rect
              x="28"
              y="28"
              width="32"
              height="18"
              rx="8.5"
              fill="#1C1B18"
            />
            {blink ? (
              <g stroke="#FAF6EE" strokeWidth="2" strokeLinecap="round">
                <line x1="35" y1="37" x2="40" y2="37" />
                <line x1="48" y1="37" x2="53" y2="37" />
              </g>
            ) : (
              <g>
                <circle cx="37.5" cy="36.5" r="2.7" fill="#FAF6EE" />
                <circle cx="50.5" cy="36.5" r="2.7" fill="#FAF6EE" />
                <circle cx="38.2" cy="35.6" r="0.9" fill="#D94322" />
                <circle cx="51.2" cy="35.6" r="0.9" fill="#D94322" />
              </g>
            )}
            <ellipse cx="32.5" cy="41.5" rx="2.3" ry="1.2" fill="#FF84A6" opacity="0.85" />
            <ellipse cx="55.5" cy="41.5" rx="2.3" ry="1.2" fill="#FF84A6" opacity="0.85" />
          </g>
        )}

        {/* ================= 2. CODEX CLI (Terminal Hoodie & Hex Knot Artisan) ================= */}
        {agentId === 'codex' && (
          <g>
            {/* Floating Geometric Interwoven Knot Emblem above Hood */}
            <g transform={`translate(44, 10) rotate(${frame * 15})`}>
              <circle cx="0" cy="-3" r="4.2" fill="none" stroke="#1C1B18" strokeWidth="1.5" />
              <circle cx="3" cy="1.8" r="4.2" fill="none" stroke="#1C1B18" strokeWidth="1.5" />
              <circle cx="-3" cy="1.8" r="4.2" fill="none" stroke="#1C1B18" strokeWidth="1.5" />
            </g>

            {/* Boots */}
            <rect x="31" y="70" width="9" height="6" rx="2.5" fill="#1C1B18" />
            <rect x="48" y="70" width="9" height="6" rx="2.5" fill="#1C1B18" />

            {/* Left Arm with Fountain Nib / Wrench */}
            <g transform={`translate(22, 52) rotate(${armWaveDeg})`}>
              <path
                d="M 0 0 L -8 -5"
                stroke="#1C1B18"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <path
                d="M -12 -11 L -6 -6 L -10 -3 Z"
                fill="#FAF6EE"
                stroke="#1C1B18"
                strokeWidth="1.5"
              />
            </g>

            {/* Right Arm */}
            <path
              d="M 65 52 L 72 58"
              stroke="#1C1B18"
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            {/* Dark Terminal Hoodie Silhouette */}
            <path
              d="M 22 44 C 20 26, 29 19, 44 19 C 59 19, 68 26, 66 44 L 68 68 C 68 71, 63 72, 44 72 C 25 72, 20 71, 20 68 Z"
              fill="#1C1B18"
              stroke="#1C1B18"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />

            {/* Paper-White Terminal Face Bezel */}
            <rect
              x="27"
              y="28"
              width="34"
              height="21"
              rx="5"
              fill="#FAF6EE"
              stroke="#FAF6EE"
              strokeWidth="1.5"
            />

            {/* >_ Prompt Eyes */}
            <g stroke="#1C1B18" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <polyline points="32,35 37,38.5 32,42" />
              {!blink && <line x1="43" y1="42" x2="52" y2="42" />}
            </g>
            {isBusy && (
              <rect x="53.5" y="34.5" width="3" height="8" fill="#D94322" />
            )}

            {/* Hoodie Strings + CLI Pocket Badge */}
            <line x1="36" y1="53" x2="36" y2="62" stroke="#FAF6EE" strokeWidth="1.7" strokeLinecap="round" />
            <line x1="52" y1="53" x2="52" y2="62" stroke="#FAF6EE" strokeWidth="1.7" strokeLinecap="round" />
            <rect x="39" y="57" width="10" height="5" rx="1.5" fill="#D94322" />
          </g>
        )}

        {/* ================= 3. GROKBOT (Cosmic Slash-Orbit Chat Ops Mascot) ================= */}
        {agentId === 'grokbot' && (
          <g>
            {/* Chat Ping Antenna (@ ear) */}
            <line x1="62" y1="26" x2="70" y2="14" stroke="#1C1B18" strokeWidth="2" strokeLinecap="round" />
            <circle cx="71" cy="13" r="4" fill="#235789" stroke="#1C1B18" strokeWidth="1.6" />

            {/* Boots */}
            <ellipse cx="35" cy="73" rx="6" ry="3.5" fill="#235789" stroke="#1C1B18" strokeWidth="1.8" />
            <ellipse cx="53" cy="73" rx="6" ry="3.5" fill="#235789" stroke="#1C1B18" strokeWidth="1.8" />

            {/* Orbit Back Arc */}
            <ellipse
              cx="44"
              cy="40"
              rx="31"
              ry="10"
              transform="rotate(-26 44 40)"
              fill="none"
              stroke="#1C1B18"
              strokeWidth="2.4"
            />

            {/* Left Expressive Arm waving */}
            <g transform={`translate(22, 52) rotate(${armWaveDeg})`}>
              <path d="M 0 0 Q -9 -4 -10 -11" fill="none" stroke="#1C1B18" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="-10" cy="-12" r="3.2" fill="#FFFDF8" stroke="#1C1B18" strokeWidth="1.7" />
            </g>
            {/* Right Arm */}
            <path d="M 65 52 Q 72 56 68 62" fill="none" stroke="#1C1B18" strokeWidth="2.5" strokeLinecap="round" />

            {/* Cobalt Cosmic Round Torso & Head */}
            <circle data-lead-body cx="44" cy="43" r="22" fill="#235789" stroke="#1C1B18" strokeWidth="2.4" />
            <path
              d="M 27 57 C 30 69, 58 69, 61 57"
              fill="#FFFDF8"
              stroke="#1C1B18"
              strokeWidth="2.1"
            />

            {/* Crisp White Face Window */}
            <ellipse cx="44" cy="41" rx="15" ry="11" fill="#FFFDF8" stroke="#1C1B18" strokeWidth="1.9" />

            {/* Mischievous Expressive Eyes + Bold Cosmic Slash */}
            {blink ? (
              <g stroke="#1C1B18" strokeWidth="2.1" strokeLinecap="round">
                <path d="M 35 40 Q 38 38 41 40" fill="none" />
                <path d="M 47 40 Q 50 38 53 40" fill="none" />
              </g>
            ) : (
              <g>
                <ellipse cx="38" cy="39.5" rx="2.6" ry="3.2" fill="#1C1B18" />
                <ellipse cx="50" cy="39.5" rx="2.6" ry="3.2" fill="#1C1B18" />
                <circle cx="37.2" cy="38.2" r="0.9" fill="#FFFDF8" />
                <circle cx="49.2" cy="38.2" r="0.9" fill="#FFFDF8" />
              </g>
            )}
            <path d="M 39 46 Q 44 49 49 45.5" fill="none" stroke="#1C1B18" strokeWidth="1.9" strokeLinecap="round" />

            {/* Orbit Front Slash Ring crossing lower-front */}
            <path
              d="M 16 53 C 28 49, 62 33, 72 27"
              fill="none"
              stroke="#FFE05B"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M 16 53 C 28 49, 62 33, 72 27"
              fill="none"
              stroke="#1C1B18"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* ================= 4. QODERBOT (Jade Clockwork Webhook Automaton) ================= */}
        {agentId === 'qoderbot' && (
          <g>
            {/* Brass Wind-Up Key on Top of Square Monitor Head */}
            <g transform={`translate(44, 15) rotate(${frame * 25})`}>
              <line x1="0" y1="0" x2="0" y2="8" stroke="#1C1B18" strokeWidth="2.2" />
              <circle cx="-4.5" cy="-2" r="4" fill="#FFE05B" stroke="#1C1B18" strokeWidth="1.7" />
              <circle cx="4.5" cy="-2" r="4" fill="#FFE05B" stroke="#1C1B18" strokeWidth="1.7" />
            </g>

            {/* Mechanical Legs & Feet */}
            <rect x="33" y="64" width="6" height="8" fill="#1D6F42" stroke="#1C1B18" strokeWidth="1.8" />
            <rect x="49" y="64" width="6" height="8" fill="#1D6F42" stroke="#1C1B18" strokeWidth="1.8" />
            <rect x="29" y="70" width="11" height="5" rx="2" fill="#1C1B18" />
            <rect x="48" y="70" width="11" height="5" rx="2" fill="#1C1B18" />

            {/* Articulated Left Pincer Arm holding Cron Punch Card */}
            <g transform={`translate(21, 52) rotate(${armWaveDeg})`}>
              <line x1="0" y1="0" x2="-9" y2="-4" stroke="#1C1B18" strokeWidth="2.4" strokeLinecap="round" />
              <rect x="-15" y="-12" width="10" height="12" rx="1.5" fill="#FFFDF8" stroke="#1C1B18" strokeWidth="1.5" />
              <line x1="-13" y1="-8" x2="-7" y2="-8" stroke="#1D6F42" strokeWidth="1.4" />
              <line x1="-13" y1="-4" x2="-9" y2="-4" stroke="#1C1B18" strokeWidth="1.2" />
            </g>
            {/* Right Arm */}
            <path d="M 66 52 L 73 56" stroke="#1C1B18" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="74" cy="57" r="2.8" fill="#FFE05B" stroke="#1C1B18" strokeWidth="1.6" />

            {/* Square CRT Monitor Head */}
            <rect
              x="21"
              y="22"
              width="46"
              height="34"
              rx="8"
              fill="#1D6F42"
              stroke="#1C1B18"
              strokeWidth="2.4"
            />
            <rect
              x="27"
              y="27"
              width="34"
              height="24"
              rx="4.5"
              fill="#FFFDF8"
              stroke="#1C1B18"
              strokeWidth="1.8"
            />

            {/* Stylized Q-Loop Eye + Dot Eye inside CRT */}
            {blink ? (
              <g stroke="#1C1B18" strokeWidth="2.1" strokeLinecap="round">
                <line x1="33" y1="38" x2="40" y2="38" />
                <line x1="48" y1="38" x2="55" y2="38" />
              </g>
            ) : (
              <g>
                <circle cx="36.5" cy="38" r="4.5" fill="none" stroke="#1D6F42" strokeWidth="2.4" />
                <line x1="38.5" y1="40" x2="42" y2="43.5" stroke="#1D6F42" strokeWidth="2.2" strokeLinecap="round" />
                <circle cx="51.5" cy="38" r="3" fill="#1C1B18" />
                <circle cx="52.3" cy="36.8" r="1" fill="#FFFDF8" />
              </g>
            )}
            <path d="M 38 46.5 L 50 46.5" stroke="#1C1B18" strokeWidth="1.8" strokeLinecap="round" />

            {/* Compact Chassis Chest */}
            <rect
              x="30"
              y="56"
              width="28"
              height="10"
              rx="3"
              fill="#FAF6EE"
              stroke="#1C1B18"
              strokeWidth="2"
            />
            <circle cx="37" cy="61" r="1.8" fill="#1D6F42" />
            <circle cx="44" cy="61" r="1.8" fill="#D94322" />
            <circle cx="51" cy="61" r="1.8" fill="#FFE05B" />
          </g>
        )}

        {/* ================= 5. CUSTOM / ANY AGENT (Chameleon Universal CLI Proxy) ================= */}
        {agentId === 'custom' && (
          <g>
            <defs>
              <clipPath id={`clip-${uid}`}>
                <rect x="26" y="21" width="36" height="32" rx="7" />
              </clipPath>
            </defs>

            {/* Two-Prong Universal CLI Plug Crown */}
            <line x1="39" y1="12" x2="39" y2="21" stroke="#1C1B18" strokeWidth="2.3" strokeLinecap="round" />
            <line x1="49" y1="12" x2="49" y2="21" stroke="#1C1B18" strokeWidth="2.3" strokeLinecap="round" />
            <rect x="34" y="17" width="20" height="5" rx="2" fill="#B45309" stroke="#1C1B18" strokeWidth="1.7" />

            {/* Boots */}
            <ellipse cx="36" cy="73" rx="5.5" ry="3.4" fill="#B45309" stroke="#1C1B18" strokeWidth="1.8" />
            <ellipse cx="52" cy="73" rx="5.5" ry="3.4" fill="#B45309" stroke="#1C1B18" strokeWidth="1.8" />

            {/* Waving Left Arm */}
            <g transform={`translate(24, 53) rotate(${armWaveDeg})`}>
              <path d="M 0 0 Q -8 -4 -9 -10" fill="none" stroke="#1C1B18" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="-9" cy="-11" r="2.8" fill="#FFFDF8" stroke="#1C1B18" strokeWidth="1.6" />
            </g>
            {/* Right Arm holding interchangeable mask edge */}
            <path d="M 64 53 Q 71 57 67 62" fill="none" stroke="#1C1B18" strokeWidth="2.4" strokeLinecap="round" />

            {/* Kraft Sketch-Paper Body & Mask */}
            <rect
              x="25"
              y="21"
              width="38"
              height="47"
              rx="11"
              fill="#FDE8C8"
              stroke="#1C1B18"
              strokeWidth="2.4"
            />
            {/* Mask Strap across Sides */}
            <line x1="25" y1="39" x2="63" y2="39" stroke="#B45309" strokeWidth="1.8" strokeDasharray="3 2" />

            {/* Sketchy Blank Chameleon Mask Face */}
            <rect
              x="28"
              y="26"
              width="32"
              height="24"
              rx="7"
              fill="#FFFDF8"
              stroke="#1C1B18"
              strokeWidth="1.9"
            />

            {/* Universal { * } Curated Braces Eyes */}
            <text
              x="44"
              y="42"
              textAnchor="middle"
              className="fill-[#1C1B18] font-mono text-[13px] font-black"
            >
              {blink ? '{ - }' : '{ * }'}
            </text>

            {/* Dangling Nametag Sticker on Chest */}
            <rect
              x="28"
              y="54"
              width="32"
              height="10.5"
              rx="2.5"
              fill="#FFFDF8"
              stroke="#B45309"
              strokeWidth="1.5"
            />
            <text
              x="44"
              y="61.5"
              textAnchor="middle"
              className="fill-[#B45309] font-mono text-[6.8px] font-bold"
            >
              {(customName && customName.trim() ? customName.trim() : 'ANY CLI').slice(0, 8)}
            </text>
          </g>
        )}
      </g>
    </svg>
  );
}

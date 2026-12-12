import { HeartPulse, Landmark, ShieldCheck, UsersRound } from "lucide-react";

// Original Kosovo riverside illustration. Static geometry keeps the home view offline.
function House({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path fill="#ffefcb" d="M0 0h52v52H0z" />
      <path fill="#cfb78d" d="M38 0h14v52H38z" />
      <path fill="#c26440" d="M-6 2L7-12h32L58 2Z" />
      <path fill="#8c4536" d="M30-12h9L58 2H43Z" />
      {[6, 18, 30, 43].map((t) => (
        <path key={t} fill="#235755" d={`M${t} 8h5v10h-5z m0 20h5v12h-5z`} />
      ))}
    </g>
  );
}
export function City() {
  return (
    <svg className="city" viewBox="0 0 660 530" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#b9e3e3" />
          <stop offset=".62" stopColor="#fff0c5" />
        </linearGradient>
        <linearGradient id="water" x2="0" y2="1">
          <stop stopColor="#408888" />
          <stop offset="1" stopColor="#a8dbcc" />
        </linearGradient>
        <clipPath id="frame">
          <path d="M0 530V310A330 310 0 0 1 660 310V530Z" />
        </clipPath>
        <pattern id="dots" width="3" height="3" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".55" fill="#083c39" opacity=".22" />
        </pattern>
      </defs>
      <g clipPath="url(#frame)">
        <path fill="url(#sky)" d="M0 0H660V530H0z" />
        <circle cx="413" cy="159" r="77" fill="#ffcf66" />
        {[
          [65, 172],
          [268, 94],
          [486, 201],
          [172, 216],
        ].map(([x, y]) => (
          <path
            key={x}
            transform={`translate(${x} ${y})`}
            fill="#fff9e9"
            d="M0 0h120Q117-7 92-7Q82-24 66-14Q45-41 28-9Q8-10 0 0"
          />
        ))}
        <path
          fill="#93c1bf"
          d="M0 180L98 238 245 159 301 194 339 171 430 240 571 136 660 175V430H0Z"
        />
        <path
          fill="#619b9a"
          d="M0 190L157 263 276 208 424 282 571 174 660 216V398H0Z"
        />
        <path
          fill="#37837b"
          d="M0 230L114 259 175 245 311 304 428 298 565 244 660 230V410H0Z"
        />
        <path
          fill="#23645f"
          d="M0 283Q103 252 246 338L429 306 660 228V414H0Z"
        />
        {Array.from({ length: 22 }, (_, i) => (
          <House
            key={i}
            x={i * 32 - 3}
            y={337 - Math.abs(i - 10) * 6 + Math.sin(i * 17) * 14}
            s={0.53 + (i % 4) * 0.13}
          />
        ))}
        <g transform="translate(185 166)">
          <path fill="#fff5d6" d="M0 200L3 47H14L19 200Z" />
          <path fill="#acb29d" d="M9 47H14L19 200H11Z" />
          <path fill="#164d50" d="M0 47L9-14 17 47Z M-3 67H20L15 76H2Z" />
          <path fill="#ffe6ba" d="M38 203V138H144V203Z" />
          <path fill="#164d50" d="M33 139a58 50 0 0 1 116 0Z" />
          <path fill="#39736d" d="M33 139q8-48 58-50-34 13-33 50" />
          <path d="M91 90V76" stroke="#164d50" strokeWidth="3" />
          <circle cx="91" cy="82" r="4" fill="#d48b44" />
          {[50, 72, 94, 116].map((x) => (
            <path key={x} fill="#22605c" d={`M${x} 171v-14q5-10 10 0v14Z`} />
          ))}
        </g>
        {Array.from({ length: 12 }, (_, i) => (
          <House
            key={i}
            x={i * 59 - 16}
            y={358 - Math.abs(i - 6) * 6 + Math.cos(i * 7) * 10}
            s={1.1 + (i % 3) * 0.22}
          />
        ))}
        <path fill="url(#water)" d="M0 365H660V530H0z" />
        {Array.from({ length: 74 }, (_, i) => (
          <path
            key={i}
            stroke={i % 3 ? "#eff6d8" : "#155355"}
            opacity=".48"
            strokeWidth={(i % 3) + 1}
            d={`M${(i * 137) % 655} ${400 + ((i * 53) % 130)}h${8 + (i % 7) * 8}`}
          />
        ))}
        <path
          fill="#16494a"
          d="M0 388L660 367V435H492q-51-70-99 0H365q-66-108-132 0H209q-35-63-76 0H0Z"
        />
        <path
          fill="#ffd8a2"
          d="M0 373L300 344 660 373V424H500q-58-85-115 0H373q-73-125-148 0H214q-42-76-88 0H0Z"
        />
        <path
          fill="none"
          stroke="#b98457"
          strokeWidth="6"
          d="M0 383L300 355 660 383M218 426q80-142 161 0M381 424q61-99 124 0M121 424q48-89 100 0"
        />
        <path
          fill="#135957"
          d="M0 378L165 395 212 440 0 487ZM660 370L552 395 493 442 660 474Z"
        />
        {[4, 40, 89, 123, 555, 600, 644, 664].map((x, i) => (
          <g key={x} transform={`translate(${x},${396 - (i % 3) * 8})`}>
            <path stroke="#154548" strokeWidth="6" d="M0 0v-101" />
            <ellipse
              cy={-70 - (i % 3) * 18}
              rx="26"
              ry={56 + (i % 3) * 18}
              fill={["#1c6354", "#92a858", "#29775b"][i % 3]}
            />
            <path fill="#103f40" opacity=".35" d="M0 0Q-50-42 0-126Z" />
          </g>
        ))}
        <path
          fill="#0c4544"
          d="M0 408Q100 432 240 530H0ZM660 409Q535 431 417 530H660Z"
        />
        {Array.from({ length: 26 }, (_, i) => (
          <ellipse
            key={i}
            cx={i < 13 ? i * 17 : 660 - (i - 13) * 17}
            cy={457 + (i % 13) * 6}
            rx="13"
            ry={24 + (i % 4) * 8}
            transform={`rotate(${i < 13 ? -38 : 38} ${i < 13 ? i * 17 : 660 - (i - 13) * 17} ${457 + (i % 13) * 6})`}
            fill={["#20695c", "#447f64", "#123e3b"][i % 3]}
          />
        ))}
        <path fill="url(#dots)" d="M0 0H660V530H0z" />
      </g>
      <g fill="none" stroke="#17504f" strokeWidth="2">
        {[
          [220, 121],
          [250, 103],
          [245, 132],
        ].map(([x, y]) => (
          <path key={x} d={`M${x} ${y}q10-2 15 6 5-9 15-10`} />
        ))}
      </g>
      <path
        d="M72 260Q111 55 350 66T585 264"
        fill="none"
        stroke="#0a635a"
        strokeWidth="2.5"
        strokeDasharray="5 7"
      />
      {[HeartPulse, ShieldCheck, Landmark, UsersRound].map((Icon, i) => (
        <g
          key={i}
          transform={
            [
              "translate(94 198)",
              "translate(345 66)",
              "translate(539 142)",
              "translate(582 260)",
            ][i]
          }
        >
          <circle cy="4" r={i === 1 ? 47 : 34} fill="#184a46" opacity=".16" />
          <circle r={i === 1 ? 47 : 34} fill="#fffdf5" />
          <circle
            r={i === 1 ? 41 : 30}
            fill={i === 1 ? "#00665d" : "#fffdf5"}
            stroke={i === 1 ? "#00665d" : "#ceddd1"}
          />
          <Icon
            x={i === 1 ? -24 : -16}
            y={i === 1 ? -24 : -16}
            size={i === 1 ? 48 : 32}
            strokeWidth="1.8"
            color={i === 1 ? "white" : "#00665d"}
          />
        </g>
      ))}
    </svg>
  );
}

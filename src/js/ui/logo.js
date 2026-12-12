// Animated Neto logo (SVG markup), used by the splash and onboarding.
const LOGO = `<svg class="nlogo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="36" height="36" aria-hidden="true" focusable="false">
<defs>
<path id="nl1" d="M30 94 C30 71.33 30 48.67 30 26 C35 31.67 40 37.33 45 43 C50 48.67 55 54.33 60 60"><animate attributeName="d" dur="9s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.3;.5;.8;1" keySplines="0 0 1 1;.65 0 .35 1;0 0 1 1;.65 0 .35 1" values="M30 94 C30 71.33 30 48.67 30 26 C35 31.67 40 37.33 45 43 C50 48.67 55 54.33 60 60;M30 94 C30 71.33 30 48.67 30 26 C35 31.67 40 37.33 45 43 C50 48.67 55 54.33 60 60;M24 96 C24 78.67 24 61.33 24 44 C24 18 72 18 72 44 C72 54 72 64 72 74;M24 96 C24 78.67 24 61.33 24 44 C24 18 72 18 72 44 C72 54 72 64 72 74;M30 94 C30 71.33 30 48.67 30 26 C35 31.67 40 37.33 45 43 C50 48.67 55 54.33 60 60"/></path>
<path id="nl2" d="M60 60 C65 65.67 70 71.33 75 77 C80 82.67 85 88.33 90 94 C90 71.33 90 48.67 90 26"><animate attributeName="d" dur="9s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.3;.5;.8;1" keySplines="0 0 1 1;.65 0 .35 1;0 0 1 1;.65 0 .35 1" values="M60 60 C65 65.67 70 71.33 75 77 C80 82.67 85 88.33 90 94 C90 71.33 90 48.67 90 26;M60 60 C65 65.67 70 71.33 75 77 C80 82.67 85 88.33 90 94 C90 71.33 90 48.67 90 26;M48 46 C48 56 48 66 48 76 C48 102 96 102 96 76 C96 58.67 96 41.33 96 24;M48 46 C48 56 48 66 48 76 C48 102 96 102 96 76 C96 58.67 96 41.33 96 24;M60 60 C65 65.67 70 71.33 75 77 C80 82.67 85 88.33 90 94 C90 71.33 90 48.67 90 26"/></path>
</defs>
<rect width="120" height="120" rx="28" fill="#17192b"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<g transform="translate(0 3.5)" stroke="#a86f00" stroke-width="17"><use href="#nl1"/><use href="#nl2"/></g>
<g stroke="#f7b500" stroke-width="17"><use href="#nl1"/><use href="#nl2"/></g>
<g transform="translate(-2.2 -2.6)" stroke="#fff1b8" stroke-width="5.5" opacity="0.9"><use href="#nl1"/><use href="#nl2"/></g>
</g>
<g fill="#f7b500">
<path d="M104 8 Q104 14 110 14 Q104 14 104 20 Q104 14 98 14 Q104 14 104 8z" opacity="0"><animate attributeName="opacity" dur="9s" repeatCount="indefinite" values="0;0;1;0;0" keyTimes="0;.49;.52;.6;1"/></path>
<path d="M12 99.5 Q12 104 16.5 104 Q12 104 12 108.5 Q12 104 7.5 104 Q12 104 12 99.5z" opacity="0"><animate attributeName="opacity" dur="9s" repeatCount="indefinite" values="0;0;1;0;0" keyTimes="0;.51;.54;.62;1"/></path>
<path d="M108 58.5 Q108 62 111.5 62 Q108 62 108 65.5 Q108 62 104.5 62 Q108 62 108 58.5z" opacity="0"><animate attributeName="opacity" dur="9s" repeatCount="indefinite" values="0;0;1;0;0" keyTimes="0;.5;.53;.58;1"/></path>
</g>
</svg>`;

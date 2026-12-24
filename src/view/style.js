import { FONT } from './util.js';
export const CSS = `
.nd{position:absolute;inset:0;pointer-events:none;font-family:${FONT};color:#eef2f8;font-size:14px;line-height:1.15;user-select:none;-webkit-user-select:none;
 --ink:#080d18;--panel:rgba(9,14,26,.88);--line:rgba(190,208,236,.16);--dim:#a9b6ca;--gold:#ffd451;--mint:#7ff0d0;--blue:#79bdff;--orange:#ffa24d}
.nd *{box-sizing:border-box}.nd button{font:inherit;color:inherit;cursor:pointer;pointer-events:auto}
.nd button:focus-visible{outline:.18em solid var(--gold);outline-offset:.15em}
.nd [hidden]{display:none!important}
.nd-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
.nd-veil{position:absolute;inset:0;background:#050912;opacity:0;pointer-events:none}
.nd-canvas.bat{cursor:none}.nd-canvas.aim{cursor:crosshair}
.nd-num{font-variant-numeric:tabular-nums}
.nd-panel{background:var(--panel);border:1px solid var(--line);border-radius:.35em}

/* score bug */
.nd-bug{position:absolute;left:1.2em;top:1.1em;display:flex;overflow:hidden;box-shadow:0 .3em 1.4em rgba(0,0,0,.35)}
.nd-bug .teams{width:9.6em}
.nd-bug .tm{display:flex;align-items:center;height:2.35em;padding:0 .7em 0 .55em;border-left:.4em solid var(--c)}
.nd-bug .tm+.tm{border-top:1px solid var(--line)}
.nd-bug .tm b{font-size:1.35em;letter-spacing:.03em}.nd-bug .tm i{font-style:normal;color:var(--gold);font-size:.75em;font-weight:700;margin-left:.6em}
.nd-bug .tm span{margin-left:auto;font-size:1.75em;font-weight:800}
.nd-bug .sit{display:grid;grid-template-columns:4.6em auto;align-items:center;border-left:1px solid var(--line);padding:.3em .8em .3em .5em;column-gap:.6em}
.nd-bug .inn{font-size:1.05em;font-weight:700;text-align:center;white-space:nowrap}
.nd-bug svg{width:3.6em;height:2.5em;display:block;margin:0 auto}
.nd-cnt{display:grid;grid-template-columns:auto auto;gap:.22em .45em;align-items:center;font-weight:800;font-size:.95em;color:var(--dim)}
.nd-dots{display:flex;gap:.26em}.nd-dots u{width:.78em;height:.78em;border-radius:50%;border:.13em solid #64738c;display:block}
.nd-dots.b u.on{background:var(--blue);border-color:var(--blue)}.nd-dots.s u.on{background:var(--orange);border-color:var(--orange)}.nd-dots.o u{border-radius:.12em}.nd-dots.o u.on{background:#eef2f8;border-color:#eef2f8}

.nd-top{position:absolute;right:1.2em;top:1.1em;display:flex;gap:.45em}
.nd-icon{width:2.7em;height:2.7em;background:var(--panel);border:1px solid var(--line);border-radius:.35em;padding:0;display:grid;place-items:center}
.nd-icon:hover{background:#1b2740}.nd-icon svg{width:1.25em;height:1.25em}

/* last pitch / batted ball read-out */
.nd-read{position:absolute;right:1.2em;top:4.6em;min-width:9.5em;padding:.5em .8em .55em;text-align:right;opacity:0;transform:translateX(.8em);transition:opacity .16s,transform .16s}
.nd-read.on{opacity:1;transform:none}
.nd-read .big{font-size:1.9em;font-weight:800}.nd-read .big small{font-size:.5em;color:var(--dim);margin-left:.25em;font-weight:700}
.nd-read .sub{color:var(--dim);font-weight:600;font-size:1em}
.nd-read dl{display:grid;grid-template-columns:auto auto;gap:.12em .8em;margin:0;justify-content:end;align-items:baseline}.nd-read dt{color:var(--dim)}.nd-read dd{margin:0;font-weight:800;font-size:1.25em}

/* player cards */
.nd-card{position:absolute;bottom:1.1em;width:16.2em;padding:.6em .8em .65em;border-bottom:.28em solid var(--c)}
.nd-card{transition:opacity .2s,transform .25s}.nd-card.off{opacity:0;transform:translateY(1.2em)}
.nd-card.l{left:1.2em}.nd-card.r{right:1.2em}
.nd-card .role{color:var(--dim);font-size:.85em;font-weight:600;display:flex;justify-content:space-between}
.nd-card .nm{font-size:1.32em;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:.08em 0 .1em}
.nd-card .nm em{font-style:normal;color:var(--gold);margin-right:.4em}
.nd-card .ln{color:#cfd8e6;font-weight:600;font-size:.95em;display:flex;justify-content:space-between}
.nd-rate{display:grid;grid-template-rows:0fr;transition:grid-template-rows .35s cubic-bezier(.2,.8,.2,1)}
.nd-rate>div{overflow:hidden;min-height:0}.nd-card.intro .nd-rate{grid-template-rows:1fr}
.nd-rate p{margin:.3em 0 0;display:grid;grid-template-columns:5.2em 1fr 2em;align-items:center;gap:.4em;font-size:.9em;font-weight:600;color:#cfd8e6}
.nd-bar{height:.42em;background:#26334b;border-radius:.2em;overflow:hidden;display:block}.nd-bar s{display:block;height:100%;width:100%;background:#cfe0f7;transform-origin:left;transform:scaleX(0)}
.nd-rate p span:last-child{text-align:right}
.nd-fat{display:grid;grid-template-columns:auto 1fr auto;gap:.5em;align-items:center;margin-top:.35em;font-size:.85em;font-weight:600;color:var(--dim)}
.nd-fat .nd-bar s{background:var(--mint)}.nd-fat.low .nd-bar s{background:var(--orange)}

/* bottom centre: pitching console, timing gauge, hints */
.nd-dock{position:absolute;left:50%;bottom:1.1em;transform:translateX(-50%);width:33em;display:flex;flex-direction:column;align-items:center;gap:.5em}
.nd-cons{width:100%;display:flex;flex-direction:column;gap:.5em}
.nd-pitches{display:grid;grid-template-columns:repeat(4,1fr);gap:.4em;width:100%}
.nd-pitches button{background:var(--panel);border:1px solid var(--line);border-radius:.35em;padding:.45em .2em;font-weight:700;font-size:1.02em;display:flex;align-items:center;justify-content:center;gap:.45em}
.nd-pitches button:hover{background:#1b2740}.nd-pitches kbd{font:inherit;font-size:.85em;border:1px solid #5a6a86;border-radius:.2em;padding:0 .38em;color:var(--dim)}
.nd-pitches button.on{background:var(--mint);color:var(--ink);border-color:var(--mint)}.nd-pitches button.on kbd{color:var(--ink);border-color:var(--ink)}
.nd-pitches button{position:relative;padding-bottom:.75em!important}.nd-pitches .rd{position:absolute;left:.6em;right:.6em;bottom:.32em;height:.2em;border-radius:.1em;background:rgba(120,140,175,.28);overflow:hidden}
.nd-pitches .rd:before{content:"";position:absolute;inset:0;transform-origin:left;transform:scaleX(var(--k,0));transition:transform .3s;background:#ffa24d}.nd-pitches .rd.hot:before{background:#ff5a4d}
.nd-meter{width:100%;padding:.45em .6em .5em}.nd-meter .cap{display:flex;justify-content:space-between;font-weight:700;margin-bottom:.35em}.nd-meter .cap span:last-child{color:var(--dim)}
.nd-track{position:relative;height:1.15em;background:#1a253a;border-radius:.2em;overflow:hidden}
.nd-track .win{position:absolute;top:0;bottom:0;background:repeating-linear-gradient(115deg,#7ff0d0 0 .35em,#5cd0b0 .35em .7em)}
.nd-track .tgt{position:absolute;top:0;bottom:0;width:.14em;margin-left:-.07em;background:var(--ink)}
.nd-track .fill{position:absolute;inset:0;transform-origin:left;transform:scaleX(0);background:rgba(207,224,247,.2)}
.nd-track .pin{position:absolute;inset:0;will-change:transform}.nd-track .pin:before{content:"";position:absolute;left:-.16em;top:0;bottom:0;width:.32em;background:#fff;box-shadow:0 0 0 .1em var(--ink)}
.nd-hint{padding:.5em .9em;font-weight:600;color:#dfe7f3;white-space:nowrap}.nd-hint b{color:var(--gold);font-weight:800}.nd-hint i{font-style:normal;color:#51607a;margin:0 .5em}
/* swing verdict: the word lands with the contact, the detail follows once the eye has had the hit */
.nd-time{position:absolute;right:1.2em;top:10em;width:20em;padding:.4em .9em .5em;border-top:.3em solid var(--t,#7ff0d0)}
.nd .lefty .nd-time{right:auto;left:1.2em;top:12.1em}.nd .lefty .nd-read{right:auto;left:1.2em;top:6.7em;text-align:left;transform:translateX(-.8em)}.nd .lefty .nd-read.on{transform:none}.nd .lefty .nd-read dl{justify-content:start}
.nd-time .more{display:grid;grid-template-rows:0fr}.nd-time .more>div{overflow:hidden;min-height:0}.nd-time.pop .more{animation:nd-more .16s .35s ease-out both}
@keyframes nd-more{from{grid-template-rows:0fr;opacity:0}to{grid-template-rows:1fr;opacity:1}}
.nd-time.early{--t:#5fb4ff}.nd-time.late{--t:#ff8a3d}.nd-time.aim{--t:#f58ad0}.nd-time.good{--t:#7ff0d0}.nd-time.best{--t:#ffd451}
.nd-time .w span{color:var(--t)}.nd-time .why{text-align:center;font-weight:700;font-size:1.1em;margin-top:.2em}
.nd-time.best .w{font-size:2.6em;line-height:1.1}
.nd-time.pop{animation:nd-pop .24s cubic-bezier(.2,1.4,.4,1)}.nd-time.early.pop,.nd-time.late.pop,.nd-time.aim.pop{animation:nd-shake .34s linear}
@keyframes nd-pop{from{transform:scale(1.25)}}@keyframes nd-shake{20%{transform:translateX(-.7em)}45%{transform:translateX(.55em)}70%{transform:translateX(-.3em)}}
@media (prefers-reduced-motion:reduce){.nd-time.pop,.nd-time.early.pop,.nd-time.late.pop,.nd-time.aim.pop{animation:none}.nd-time .more{grid-template-rows:1fr}}
.nd-time .w{text-align:center;font-weight:800;font-size:1.85em;line-height:1.15}.nd-time .w small{white-space:nowrap}.nd-time .w small{font-size:.62em;font-weight:700;color:var(--dim);margin-left:.5em}
.nd-gauge{position:relative;height:.7em;margin:.35em 0 .2em;background:#1a253a;border-radius:.2em}
.nd-gauge .ok{position:absolute;left:40.1%;right:40.1%;top:0;bottom:0;background:var(--mint)}
.nd-gauge .pt{position:absolute;top:-.3em;bottom:-.3em;left:50%;width:.34em;margin-left:-.17em;background:#fff;box-shadow:0 0 0 .12em var(--ink);border-radius:.1em}
.nd-time .lb{display:flex;justify-content:space-between;color:var(--dim);font-size:.85em;font-weight:700}

/* call-outs */
.nd-call{position:absolute;left:50%;top:2.4%;transform:translateX(-50%);text-align:center;opacity:0;padding:.35em 1.5em .5em;white-space:nowrap;min-width:12em}
.nd-call.on{opacity:1;animation:nd-in .22s cubic-bezier(.2,.9,.3,1)}
.nd-call .t{font-size:1.9em;font-weight:800}.nd-call .d{color:var(--dim);font-weight:600;font-size:1.05em}
.nd-call.big{border-top:.28em solid var(--c)}.nd-call.big .t{font-size:3em}.nd-call.big .d{font-size:1.25em;color:#dfe7f3}
.nd-call.hr{background:var(--gold);color:var(--ink);border:0;padding:.4em 2.4em .6em}.nd-call.hr .t{font-size:4.3em;line-height:1}.nd-call.hr .d{color:var(--ink);font-size:1.5em;font-weight:800}
@keyframes nd-in{from{transform:translateX(-50%) translateY(-.7em) scale(.96)}to{transform:translateX(-50%)}}
.nd-skip{position:absolute;left:50%;bottom:1.4em;transform:translateX(-50%);color:#dfe7f3;font-weight:600;padding:.35em .9em}

/* panels */
.nd-shade{position:absolute;inset:0;background:rgba(5,9,18,.62);display:grid;place-items:center;pointer-events:auto}
.nd-box{background:#0c1322;border:1px solid var(--line);border-radius:.5em;padding:1.6em 1.9em;max-width:94vw;max-height:94vh;overflow:auto}
.nd-box h2{margin:0 0 .1em;font-size:2.3em;font-weight:800;line-height:1.05}.nd-box .sub{color:var(--dim);font-weight:600;font-size:1.1em;margin:0 0 1em}
.nd-btn{background:#1a253c;border:1px solid #35456a;border-radius:.35em;padding:.62em 1.3em;font-weight:700!important;font-size:1.1em!important}.nd-btn:hover{background:#25355a}
.nd button.go{background:var(--gold);border-color:var(--gold);color:var(--ink)}.nd-btn.go:hover{background:#ffe07c}
.nd-row{display:flex;gap:.6em;flex-wrap:wrap}
.nd-seg{display:flex;gap:.3em}.nd-seg button{background:#141d31;border:1px solid #2d3b5a;border-radius:.3em;padding:.35em .85em;font-weight:700}.nd .nd-seg button[aria-checked=true]{background:#e6edf8;color:var(--ink);border-color:#e6edf8}
.nd-set{display:grid;grid-template-columns:auto auto;gap:.6em 1.4em;align-items:center;justify-content:start;margin:0 0 1.2em;font-weight:600}
.nd-how{display:grid;grid-template-columns:1fr 1fr;gap:1.6em;margin:0 0 1.2em;max-width:50em}
.nd-how h3{margin:0 0 .4em;font-size:1.2em;color:var(--gold)}.nd-how p{margin:0 0 .4em;color:#d5deeb;font-size:1.02em;line-height:1.35}
.nd-how kbd{font:inherit;font-weight:700;border:1px solid #5a6a86;border-radius:.2em;padding:0 .35em}
.nd table{border-collapse:collapse}.nd th{color:var(--dim);font-weight:700;font-size:.9em}.nd td,.nd th{padding:.22em .5em;text-align:center}.nd td:first-child,.nd th:first-child{text-align:left}
.nd-line{font-size:1.2em;margin:0 0 .9em}.nd-line td{font-weight:700;border-top:1px solid var(--line)}.nd-line td.tot{color:var(--gold);font-weight:800}.nd-line td:first-child{border-left:.35em solid var(--c);padding-right:1.4em}
.nd-boxes{display:grid;grid-template-columns:auto auto;gap:1.6em;margin-bottom:1em}.nd-boxes td{font-size:.95em;border-top:1px solid rgba(190,208,236,.09);padding:.14em .45em}.nd-boxes h4{margin:0 0 .2em;font-size:1.1em}
.nd-boxes td small{color:var(--dim);margin-left:.35em}.nd-boxes .pt{color:#d5deeb;margin:.4em 0 0;font-weight:600;font-size:.95em}
.nd-break{position:absolute;inset:0;display:grid;place-items:center}.nd-break .nd-box{pointer-events:auto;cursor:pointer;min-width:30em}

/* title */
.nd-title{position:absolute;inset:0;pointer-events:auto;background:linear-gradient(90deg,rgba(5,9,18,.9) 0,rgba(5,9,18,.66) 36%,rgba(5,9,18,0) 70%);display:flex;flex-direction:column;justify-content:center;padding:0 0 0 6.5vw}
.nd-title h1{margin:0;font-size:6.6em;line-height:.88;font-weight:800;letter-spacing:-.015em}.nd-title h1 span{display:block;color:var(--gold)}
.nd-title .lead{font-size:1.35em;color:#d5deeb;margin:.9em 0 1.4em;max-width:23em;line-height:1.35}
.nd-diff{display:flex;flex-direction:column;gap:.4em;width:27em;margin-bottom:1.2em}
.nd-diff button{display:grid;grid-template-columns:1.6em 6em 1fr;align-items:center;text-align:left;background:rgba(14,21,38,.9);border:1px solid #2d3b5a;border-radius:.35em;padding:.62em .8em}
.nd-diff button:hover{border-color:#6e83ad}.nd-diff b{font-size:1.2em}.nd-diff span{color:var(--dim);font-weight:600}
.nd-diff u{width:.95em;height:.95em;border-radius:50%;border:.15em solid #8494b0}.nd-diff button[aria-checked=true]{border-color:var(--gold);background:rgba(40,36,24,.92)}.nd-diff button[aria-checked=true] u{border-color:var(--gold);background:radial-gradient(var(--gold) 45%,transparent 50%)}
.nd-title .nd-set{margin:1.6em 0 0;color:var(--dim)}
@media (prefers-reduced-motion:reduce){.nd *,.nd-call.on{transition:none!important;animation:none!important}}
`;

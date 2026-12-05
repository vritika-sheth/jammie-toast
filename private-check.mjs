import { freshnessQuestions, toastScore, toastLabel, toast } from "./toast.mjs";
const toastColor = score => score >= 80 ? "#e9b75e" : score >= 60 ? "#c98a35" : score >= 40 ? "#8a4f1c" : "#2b160c";

// Keep the original Canvas card layout for the private self-check.
function svgImg(svg){return new Promise(r=>{const m=new Image();m.onload=()=>r(m);m.onerror=()=>r(m);m.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)})}
async function base(pill){
 try{await document.fonts.load("90px Anton");await document.fonts.load("24px 'JetBrains Mono'");await document.fonts.load("800 30px 'Hanken Grotesk'")}catch(e){}
 const cv=document.createElement("canvas");cv.width=1200;cv.height=627;const c=cv.getContext("2d");
 c.fillStyle="#c8323a";c.fillRect(0,0,1200,627);
 c.beginPath();c.roundRect?c.roundRect(26,26,1148,575,40):c.rect(26,26,1148,575);c.fillStyle="#fdf3e1";c.fill();c.setLineDash([18,12]);c.lineWidth=5;c.strokeStyle="#1a1213";c.stroke();c.setLineDash([]);
 c.fillStyle="#c8323a";c.font="54px Anton, Impact, sans-serif";c.fillText("jammie",70,108);
 c.font="800 22px 'Hanken Grotesk',sans-serif";const w=c.measureText(pill).width+44;
 c.beginPath();c.roundRect?c.roundRect(70,128,w,50,25):c.rect(70,128,w,50);c.fillStyle="#1a1213";c.fill();c.fillStyle="#fdf3e1";c.textAlign="center";c.fillText(pill,70+w/2,160);c.textAlign="left";
 c.fillStyle="#1a1213";return [cv,c];}
function foot(c,l){c.fillStyle="#1a1213";c.font="20px 'JetBrains Mono',monospace";c.fillText(l,70,572);c.fillStyle="#c8323a";c.font="40px Anton, Impact, sans-serif";c.textAlign="right";c.fillText("jammie.ai",1130,572);c.textAlign="left"}
const blobOf=cv=>new Promise(r=>cv.toBlob(r,"image/png"));
async function ownCard(r){
 const [cv,c]=await base("private creative check");
 c.font="800 34px 'Hanken Grotesk',sans-serif";c.fillText("your brand",70,245);
 c.font="210px Anton, Impact, sans-serif";c.fillText(String(r.score),70,440);
 c.font="800 36px 'Hanken Grotesk',sans-serif";c.fillStyle=toastColor(r.score);c.fillText(toastLabel(r.score),70,490);
 c.fillStyle="#1a1213";c.font="22px 'JetBrains Mono',monospace";c.fillText("fresh "+r.fresh+" · remix "+r.remix+" · burnt "+r.burnt,70,530);
 foot(c,"private gut-check, for fun. not real analytics.");
 try{c.drawImage(await svgImg(toast(r.score)),790,130,340,340)}catch(e){}
 return blobOf(cv);}

export function mountPrivateCheck(root) {
  let answers = [];
  let imageUrl;
  let generation = 0;
  function makeButton(label, handler, css = "btn alt") {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.className = css;
    button.addEventListener("click", handler);
    return button;
  }
  function ask(index) {
    generation++;
    if (imageUrl) { URL.revokeObjectURL(imageUrl); imageUrl = null; }
    const [prompt, choices] = freshnessQuestions[index];
    const title = document.createElement("h2");
    title.tabIndex = -1;
    title.textContent = prompt;
    const progress = document.createElement("p");
    progress.className = "mono";
    progress.textContent = `${index + 1} of ${freshnessQuestions.length}`;
    root.replaceChildren(progress, title, ...choices.map(([label, value]) =>
      makeButton(label, () => {
        answers.push(value);
        if (index + 1 < freshnessQuestions.length) ask(index + 1);
        else void result();
      }, "opt")
    ));
    title.focus({ preventScroll: true });
  }
  async function result() {
    const version = ++generation;
    const [fresh, burnt, remix] = answers;
    const score = toastScore({ fresh, burnt, remix });
    const title = document.createElement("h2");
    title.tabIndex = -1;
    title.textContent = `${score} · ${toastLabel(score)}`;
    const details = document.createElement("p");
    details.textContent = "A private creative freshness gut-check. Take what helps and leave the rest.";
    root.replaceChildren(title, details, makeButton("try again", start));
    title.focus({ preventScroll: true });
    try {
      const blob = await ownCard({ score, fresh, burnt, remix });
      if (!blob || version !== generation) return;
      imageUrl = URL.createObjectURL(blob);
      const image = new Image();
      image.className = "legacy-image";
      image.alt = `Private freshness scorecard, ${score} out of 100.`;
      image.src = imageUrl;
      const download = document.createElement("a");
      download.className = "btn alt";
      download.textContent = "download private scorecard";
      download.href = imageUrl;
      download.download = "jammie-private-toast.png";
      root.append(image, download);
    } catch {
      // Keep the local result usable if Canvas is unavailable.
    }
  }
  function start() { answers = []; ask(0); }
  root.append(makeButton("start private check", start));
}

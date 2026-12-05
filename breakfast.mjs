import { officialWaitlist } from "./breakfast-config.mjs";
import {
  groups, contributions, formats, chairMinutes, campaignFor, readInvitation,
  invitationFragment, creativeDirection, replies,
} from "./breakfast-data.mjs";
import { toast } from "./toast.mjs";
import { mountPrivateCheck } from "./private-check.mjs";

const element = id => document.getElementById(id);
const panel = element("panel");
const scene = element("table-scene");
const feedback = element("feedback");
const manual = element("manual-copy");
const discovery = element("discovery");
const jammieLink = element("jammie-link");
const defaultWaitlist = "https://jammie.ai/";
const shareMessage = "I saved you a chair at the breakfast table. A little something for your brand today.";
const actions = ["invitation_created", "recipient_opened", "pass_the_toast_started"];
let campaign = campaignFor(new URLSearchParams(location.search).get("ref"));
let sharing = false;
let daily = readSession("breakfast.daily") ?? {};

function node(tag, text, props = {}) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  Object.assign(item, props);
  return item;
}

function button(text, onClick, css = "btn") {
  const item = node("button", text, { type: "button", className: css });
  item.addEventListener("click", onClick);
  return item;
}

function selectControl(name, label, options) {
  const select = node("select", undefined, { id: name });
  for (const [value, text] of options) select.append(node("option", text, { value }));
  return [node("label", label, { htmlFor: name, className: "option-label" }), select];
}

function heading(text, tag = "h1") {
  return node(tag, text, { tabIndex: -1 });
}

function stage(content, art = "empty", focus = true) {
  panel.replaceChildren(...content);
  scene.dataset.scene = art;
  clearFeedback();
  if (focus) panel.querySelector("h1, h2")?.focus({ preventScroll: true });
}

function clearFeedback() {
  feedback.textContent = "";
  manual.hidden = true;
  manual.value = "";
}

function readSession(key) {
  try { return JSON.parse(sessionStorage.getItem(key) || "null"); }
  catch { return null; }
}

function saveSession(key, value) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch {}
}

function readIds(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    if (Array.isArray(value)) return value.filter(id => typeof id === "string").slice(-99);
  } catch {}
  return (readSession(key) ?? []).slice(-99);
}

function markId(key, id) {
  const next = [...readIds(key).filter(previous => previous !== id), id];
  saveSession(key, next);
  try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
}

function today() { return new Date().toISOString().slice(0, 10); }

function renderBoard() {
  const list = element("board-counts");
  list.replaceChildren();
  if (daily.date !== today()) daily = { date: today() };
  for (const [key, label] of Object.entries({
    ideas: "fresh ideas prepared", chairs: "spare chairs offered",
    opened: "contributions opened", passed: "new invites passed forward",
  })) {
    if (!Number.isSafeInteger(daily[key]) || daily[key] <= 0) continue;
    const item = node("div", undefined, { className: "row" });
    item.append(node("dt", label), node("dd", String(daily[key])));
    list.append(item);
  }
  if (!list.childElementCount) element("board-status").textContent =
    "No activity recorded in this tab today. Community totals are unavailable.";
  else element("board-status").textContent =
    "Activity in this tab today (UTC). Community totals are unavailable.";
}

function track(event, { kind, format, passed } = {}) {
  const detail = { event, campaign, ...(kind ? { kind } : {}), ...(format ? { format } : {}) };
  window.dispatchEvent(new CustomEvent("breakfast-table:event", { detail }));
  if (!actions.includes(event)) return;
  if (daily.date !== today()) daily = { date: today() };
  if (event === "invitation_created") {
    const key = kind === "idea" ? "ideas" : kind === "chair" ? "chairs" : null;
    if (key) daily[key] = (daily[key] ?? 0) + 1;
    if (passed) daily.passed = (daily.passed ?? 0) + 1;
  }
  if (event === "recipient_opened") daily.opened = (daily.opened ?? 0) + 1;
  saveSession("breakfast.daily", daily);
  renderBoard();
}

async function copy(text, success) {
  clearFeedback();
  try {
    await navigator.clipboard.writeText(text);
    feedback.textContent = success;
    return true;
  } catch {
    manual.hidden = false;
    manual.value = text;
    feedback.textContent = "Select and copy the text below.";
    manual.focus();
    manual.select();
    return false;
  }
}

async function share(text, url) {
  if (sharing) return;
  sharing = true;
  clearFeedback();
  try {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(url ? { text, url } : { text });
        feedback.textContent = "Share sheet closed. You can also copy this.";
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    await copy(url ? `${text}\n${url}` : text, url ? "Invitation copied. Paste it into a message." : "Reply copied. Send it when you’re ready.");
  } finally { sharing = false; }
}

function appUrl() { return new URL(location.pathname, location.origin); }

function makeInvitation(kind, option, minutes) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
  const url = appUrl();
  url.hash = invitationFragment({ kind, option, minutes, id, campaign });
  markId("breakfast.sent", id);
  return url.href;
}

function invitationNote(kind, option, minutes) {
  const note = node("div", undefined, { className: "note-card" });
  note.append(
    node("strong", minutes ? `${groups[kind].name} · ${minutes} minutes` : groups[kind].name),
    node("p", contributions[kind][option][0])
  );
  return note;
}

function home(focus = true) {
  discovery.hidden = true;
  element("legacy").hidden = false;
  const title = heading("good ideas are better ");
  title.append(node("em", "shared."));
  stage([
    title,
    node("p", "know someone building a brand? leave them a fresh idea, a customer’s perspective or a spare chair."),
    button("be their teammate for 30 seconds", () => {
      track("experience_started");
      compose();
    }),
  ], "empty", focus);
}

function compose(passed = false) {
  discovery.hidden = true;
  let chosen;
  const detail = node("div");
  const choices = node("div");
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-label", "Choose a contribution");
  for (const [kind, group] of Object.entries(groups)) {
    const choice = button("", () => {
      chosen = kind;
      for (const option of choices.children) option.setAttribute("aria-pressed", String(option === choice));
      scene.dataset.scene = "selected";
      track("contribution_selected", { kind });
      const [label, select] = selectControl("contribution", "What would you like to leave?", Object.entries(contributions[kind]).map(([id, [text]]) => [id, text]));
      const time = kind === "chair" ? selectControl("minutes", "How much time can you offer?", chairMinutes.map(minutes => [String(minutes), `${minutes} minutes`])) : [];
      detail.replaceChildren(label, select, ...time, button("save their place", () => {
        const minutes = time.length ? Number(time[1].value) : 0;
        const url = makeInvitation(chosen, select.value, minutes);
        track("invitation_created", { kind: chosen, passed });
        senderReady(chosen, select.value, minutes, url, passed);
      }));
      select.focus({ preventScroll: true });
    }, "opt");
    choice.setAttribute("aria-pressed", "false");
    choice.append(node("span", `${group.icon}  ${group.name}`), node("small", group.detail));
    choices.append(choice);
  }
  stage([heading("leave something fresh."), choices, detail]);
}

function senderReady(kind, option, minutes, url, passed) {
  stage([
    heading("a little something for them."),
    invitationNote(kind, option, minutes),
    node("p", "send this link to the person you had in mind. it opens their place at the table."),
    button("share invitation", () => { track("share_initiated", { kind }); void share(shareMessage, url); }),
    button("copy invitation link", () => { track("share_initiated", { kind }); void copy(url, "Invitation link copied."); }, "btn alt"),
    button("leave another contribution", () => compose(passed), "btn alt"),
  ], "prepared");
}

function pass() {
  track("pass_the_toast_started");
  history.replaceState(null, "", appUrl().href);
  compose(true);
}

function showRecipient(invitation, focus) {
  campaign = invitation.campaign;
  element("legacy").hidden = true;
  discovery.hidden = true;
  if (!readIds("breakfast.sent").includes(invitation.id) && !readIds("breakfast.opened").includes(invitation.id)) {
    markId("breakfast.opened", invitation.id);
    track("recipient_opened", invitation);
  }
  const { kind, minutes } = invitation;
  const item = groups[kind];
  stage([
    heading("someone saved you a chair."),
    node("p", minutes ? `${item.name} · ${minutes} minutes` : item.detail),
    button(kind === "chair" ? "pull up the chair" : "open my note", () => {
      track("contribution_revealed", { kind });
      showContribution(invitation);
    }),
  ], "prepared", focus);
}

function showContribution(invitation) {
  const { kind, option, minutes } = invitation;
  const content = [
    heading("someone brought you something fresh."),
    invitationNote(kind, option, minutes),
  ];
  if (kind === "chair") {
    const replyBox = node("div");
    const [label, select] = selectControl("reply", "How would you like to reply?", [
      ["accept", "accept"], ["another", "propose another time"], ["decline", "politely decline"],
    ]);
    let accepted = false;
    content.push(label, select, button("prepare my reply", () => {
      const choice = select.value;
      const text = replies[choice];
      if (choice === "accept" && !accepted) { accepted = true; track("chair_accepted", { kind }); }
      scene.dataset.scene = choice === "accept" ? "occupied" : "opened";
      clearFeedback();
      replyBox.replaceChildren(
        node("p", text, { className: "note-card" }),
        node("p", "Send it in your own messaging app. Nothing is booked or sent here.", { className: "mono" }),
        button("share reply", () => { track("reply_initiated", { kind }); void share(text); }),
        button("copy reply", () => { track("reply_initiated", { kind }); void copy(text, "Reply copied. Send it when you’re ready."); }, "btn alt")
      );
      replyBox.querySelector("button").focus({ preventScroll: true });
    }), replyBox);
  } else {
    const [label, select] = selectControl("format", "Turn this into a starting point", Object.entries(formats));
    const direction = node("div", undefined, { className: "direction", hidden: true });
    content.push(label, select, button("make a creative direction", () => {
      const format = select.value;
      const text = creativeDirection(kind, option, format);
      if (!text) return;
      clearFeedback();
      track("creative_direction_created", { kind, format });
      direction.hidden = false;
      direction.replaceChildren(
        heading(formats[format], "h3"),
        node("p", text),
        node("p", "A starting point to adapt. Nothing is published.", { className: "mono" }),
        button("copy direction", async () => {
          if (await copy(text, "Creative direction copied.")) track("creative_direction_copied", { kind, format });
        }, "btn alt")
      );
      direction.querySelector("h3").focus({ preventScroll: true });
    }), direction);
  }
  content.push(node("p", "someone made your day a little fresher. know another founder who could use a little help?"),
    button("pass the toast", pass, "btn alt"));
  stage(content, "opened");
  discovery.hidden = false;
}

function route(focus = true) {
  if (!location.hash || !location.hash.startsWith("#chair")) return home(focus);
  const invitation = readInvitation(location.hash);
  if (invitation) return showRecipient(invitation, focus);
  discovery.hidden = true;
  element("legacy").hidden = true;
  stage([
    heading("this chair couldn’t be opened."),
    node("p", "try opening the complete invitation link, or leave something fresh for someone yourself."),
    button("back to the table", () => { history.replaceState(null, "", appUrl().href); home(); }),
  ], "empty", focus);
}

let destination = defaultWaitlist;
try {
  const configured = new URL(officialWaitlist);
  if (configured.protocol === "https:" && !configured.username && !configured.password) destination = configured.href;
} catch {}
jammieLink.href = destination;
jammieLink.addEventListener("click", () => track("jammie_clicked"));
element("waitlist-note").textContent = destination === defaultWaitlist ? "Opens the Jammie.ai homepage." : "";
element("discover-pass").addEventListener("click", pass);
element("table-toast").innerHTML = toast(88);
mountPrivateCheck(element("legacy-content"));
window.addEventListener("hashchange", () => route());
renderBoard();
route(false);

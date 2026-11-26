(() => {
  "use strict";
  if (customElements.get("concord-study-prompt")) return;

  class StudyPrompt extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const root = this.attachShadow({ mode: "open" });
      root.innerHTML = `
<style>
:host{display:block;margin:18px 0;color:#203630;font:inherit}*{box-sizing:border-box}
details.guide{background:#fff;border:1px solid #bccfc3;border-radius:8px;padding:14px 18px}
summary{cursor:pointer;color:#225740;font-weight:650}summary:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid #438168;outline-offset:2px}
p{line-height:1.5;margin:8px 0}.hint{color:#435b50}.fields{display:grid;grid-template-columns:1fr 1fr;gap:14px}
label{display:block;font-weight:600;margin:12px 0 5px}textarea,select{font:inherit;width:100%;padding:8px;border:1px solid #91a49a;border-radius:4px;background:#fff;color:inherit}
textarea{min-height:7em;resize:vertical}.check{display:flex;align-items:baseline;gap:7px;margin-top:10px;font-weight:400}.check input{width:auto;margin:0}
.controls{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}button{font:inherit;color:#164632;background:white;border:1px solid #789b89;border-radius:4px;padding:7px 12px;cursor:pointer}button.primary{background:#195c43;color:white}button:disabled{opacity:.55}
h3{font-size:1.04em;margin:18px 0 4px}.workflow{margin:12px 0}.feedback{color:#214b38}.feedback:empty{margin:0}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;background:#f5f7f5;border-radius:4px;padding:9px}
@media(max-width:650px){.fields{grid-template-columns:1fr;gap:0}details.guide{padding:12px}}
</style>
<details class="guide" open><summary>Prepare a question for the models</summary>
<p>The fatigue question below is an example written for this calculator. Replace both the question and its answer options with your own. Enter 2–6 clinical options, one per line. Send the same wording and option order to each model in a fresh chat, with the same web-search setting.</p>
<div class="fields"><div><label for="question">Example clinical question — edit before copying</label>
<textarea id="question" rows="4">In patients with metastatic castration-resistant prostate cancer starting a new systemic therapy, how would you routinely assess fatigue?</textarea></div>
<div><label for="options">Example answer options — edit before copying</label>
<textarea id="options" rows="4">Clinician assessment alone
A patient-reported questionnaire alone
Both a clinician assessment and a patient-reported questionnaire</textarea></div></div>
<label class="check"><input id="abstain" type="checkbox" checked>Include “Abstain/unqualified to answer” as the last option</label>
<label for="access">Web-search instruction for all models</label><select id="access"><option value="off">Do not use web search</option><option value="on">Use web search</option></select>
<div class="controls"><button type="button" class="primary" id="copy" disabled>Copy study prompt and question</button></div>
<p class="hint">This copies the full task A instructions and your question into one message. The study used the same instructions with a separate question file. Its prompt asked each model to simulate 106 panellists, predict a percentage for every option and return the votes in the listed order.</p>
<details class="workflow"><summary>Use the original two-file study workflow</summary>
<p>Download both files, attach them to a fresh chat and send the study message below. The question file uses your edits above. Use the same files and message for every model.</p>
<div class="controls"><button type="button" id="master" disabled>Download original instructions (.md)</button><button type="button" id="questions">Download your question (.json)</button></div>
<pre id="launch"></pre><button type="button" id="copyLaunch" disabled>Copy study message</button>
</details>
<h3>Which numbers go into the calculator?</h3>
<p>Use each model’s <code>c1_distribution</code>, the prediction for the full panel. Enter the clinical options in their original order. If you included abstention, remove its percentage and rescale the clinical options to total 100% for each model. For example, 54%, 27%, 9% and 10% abstaining becomes <strong>60, 30, 10</strong>. If all votes are abstentions, that response cannot be used.</p>
<p id="feedback" role="status" class="feedback"></p><textarea id="manual" aria-label="Select and copy the prepared text" hidden readonly></textarea>
</details>`;
      const el = id => root.getElementById(id);
      const status = text => { el("feedback").textContent = text; };
      const answer = () => {
        const question = el("question").value.trim();
        const options = el("options").value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
        if (!question) throw Error("Enter the clinical question before continuing.");
        if (options.length < 2 || options.length > 6) throw Error("Enter 2–6 clinical answer options, one per line.");
        if (new Set(options.map(value => value.toLowerCase())).size !== options.length) throw Error("Give each clinical option a distinct label.");
        if (options.some(value => /^(abstain|unqualified to answer)(?:\b|\/)/i.test(value))) throw Error("Use the checkbox to include abstention and keep only clinical answers in the option list.");
        if (el("abstain").checked) options.push("Abstain/unqualified to answer");
        return JSON.stringify([{question_id:"Q1", question, options}], null, 2);
      };
      const download = (name, contents, type) => {
        const url = URL.createObjectURL(new Blob([contents], {type}));
        const link = document.createElement("a");
        link.href = url; link.download = name;
        root.append(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      };
      const copy = async (value, message) => {
        el("manual").hidden = true;
        try {
          await navigator.clipboard.writeText(value);
          status(message);
        } catch {
          const field = el("manual");
          field.value = value; field.hidden = false; field.focus(); field.select();
          let ok = false;
          try { ok = document.execCommand("copy"); } catch { /* Manual selection remains available. */ }
          if (ok) field.hidden = true;
          status(ok ? message : "The text is selected below. Use your device’s Copy command.");
        }
      };
      el("questions").onclick = () => {
        try { download("CONCORD-PC_questions.json", answer(), "application/json"); status("Your question file is ready."); }
        catch (error) { status(error.message); }
      };
      root.addEventListener("input", () => { status(""); el("manual").hidden = true; });
      const load = async () => {
        const inline = document.getElementById("concord-prompt-source");
        const source = inline ? JSON.parse(inline.textContent) : await fetch("task-a-source.json").then(r => {
          if (!r.ok) throw Error("Could not load the study instructions. Reload the page to try again.");
          return r.json();
        });
        const update = () => { el("launch").textContent = source.messages[el("access").value]; };
        update(); el("access").addEventListener("change",update);
        el("master").onclick = () => download("CONCORD-PC_master_prompt.md",source.master,"text/markdown;charset=utf-8");
        el("copyLaunch").onclick = () => copy(el("launch").textContent, "Study message copied.");
        el("copy").onclick = () => {
          try {
            const question = answer();
            const instruction = el("access").value === "on" ? "Use web search." : "Do not use web search.";
            const text = instruction + "\n\n" + source.instructions + "\n\n## QUESTIONS\n\nProcess the question below using the listed options in order.\n\n" + question;
            copy(text, "Study prompt and question copied. Paste the same message into each model.");
          } catch (error) { status(error.message); }
        };
        ["master","copyLaunch","copy"].forEach(id => {el(id).disabled = false;});
      };
      load().catch(() => status("Could not load the study instructions. Reload the page to try again."));
    }
  }
  customElements.define("concord-study-prompt",StudyPrompt);
})();

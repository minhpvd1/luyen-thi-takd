(() => {
  "use strict";

  function createPart1Master(D, getState, saveState, helpers) {
    const { esc, shuffle, speakEn, addWrongItem, removeWrongItem, showToast } = helpers;

    const p1 = {
      sub: "matchup", // matchup | gaps | abcd | typing | wrong
      muIdx: 0,
      muAns: {},
      muChecked: false,
      muShuffledDefs: null,

      gapIdx: 0,
      gapAns: {},
      gapChecked: false,

      abcdPool: [],
      abcdIdx: 0,
      abcdAns: {},
      abcdChecked: false,

      typeItems: [],
      typeIdx: 0,
      typeInput: "",
      typeChecked: false,
      typeScore: 0,
    };

    function getMatchupData() {
      const base = D.part1.matchupSets[p1.muIdx] || D.part1.matchupSets[0];
      if (!p1.muShuffledDefs) return base;
      const map = {};
      const letters = base.definitions.map((d) => d.letter);
      p1.muShuffledDefs.forEach((d, i) => {
        map[d.origLetter] = letters[i];
      });
      return {
        ...base,
        items: base.items.map((it) => ({ ...it, answer: map[it.answer] || it.answer })),
        definitions: p1.muShuffledDefs.map((d, i) => ({ letter: letters[i], text: d.text })),
      };
    }

    function reshuffleMatchup() {
      const base = D.part1.matchupSets[p1.muIdx] || D.part1.matchupSets[0];
      p1.muShuffledDefs = shuffle(
        base.definitions.map((d) => ({ origLetter: d.letter, text: d.text }))
      );
      p1.muAns = {};
      p1.muChecked = false;
    }

    function initAbcdPool() {
      p1.abcdPool = shuffle(D.part1.abcdItems).slice(0, 10);
      p1.abcdAns = {};
      p1.abcdChecked = false;
    }

    function initTyping() {
      p1.typeItems = shuffle(D.vocab).slice(0, 10);
      p1.typeIdx = 0;
      p1.typeInput = "";
      p1.typeChecked = false;
      p1.typeScore = 0;
    }

    function renderMatchup() {
      const data = getMatchupData();
      const letters = data.definitions.map((d) => d.letter);
      let okCount = 0;
      if (p1.muChecked) {
        data.items.forEach((it) => {
          if (p1.muAns[it.num] === it.answer) okCount++;
        });
      }

      return `
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
          ${D.part1.matchupSets
            .map(
              (s, i) =>
                `<button type="button" class="btn btn-sm ${p1.muIdx === i ? "btn-primary" : ""}" data-p1-mu="${i}">${esc(s.shortLabel)}</button>`
            )
            .join("")}
        </div>
        <div style="font-weight:600;margin-bottom:10px;color:var(--ink-secondary);">${esc(data.title)} (10 thuật ngữ)</div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Thuật ngữ</th><th style="width:110px;">Chọn</th><th>Định nghĩa</th></tr></thead>
            <tbody>
              ${data.items
                .map((it, idx) => {
                  const def = data.definitions[idx];
                  const val = p1.muAns[it.num] || "";
                  const ok = p1.muChecked && val === it.answer;
                  const bad = p1.muChecked && val !== it.answer;
                  return `
                    <tr>
                      <td>
                        <strong>${it.num}. ${esc(it.term)}</strong>
                        <button type="button" class="btn btn-sm" style="margin-left:6px;padding:2px 6px;" data-speak="${esc(it.term)}" title="Nghe phát âm">🔊</button>
                      </td>
                      <td>
                        <select class="select" data-p1-mu-q="${it.num}" ${p1.muChecked ? "disabled" : ""}>
                          <option value="">--</option>
                          ${letters.map((l) => `<option value="${l}" ${val === l ? "selected" : ""}>${l}</option>`).join("")}
                        </select>
                        ${ok ? '<span class="badge badge-done" style="margin-top:4px;">✓ Đúng</span>' : ""}
                        ${bad ? `<span class="badge badge-error" style="margin-top:4px;">Đáp án: ${it.answer}</span>` : ""}
                      </td>
                      <td><strong>${esc(def.letter)}.</strong> ${esc(def.text)}</td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
        <div style="margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="p1-mu-check" ${p1.muChecked ? "disabled" : ""}>Chấm điểm</button>
          <button type="button" class="btn" id="p1-mu-reset">Làm lại (Xáo trộn)</button>
          ${p1.muChecked ? `<span class="badge badge-done">Đúng ${okCount} / ${data.items.length}</span>` : ""}
        </div>
      `;
    }

    function renderGaps() {
      const gs = D.part1.gapSets[p1.gapIdx] || D.part1.gapSets[0];
      let okCount = 0;
      if (p1.gapChecked) {
        gs.items.forEach((it) => {
          if ((p1.gapAns[it.num] || "").trim().toLowerCase() === it.answer.toLowerCase()) okCount++;
        });
      }

      return `
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
          ${D.part1.gapSets
            .map(
              (s, i) =>
                `<button type="button" class="btn btn-sm ${p1.gapIdx === i ? "btn-primary" : ""}" data-p1-gapset="${i}">${esc(s.title)}</button>`
            )
            .join("")}
        </div>
        <div class="alert" style="margin-bottom:12px;">
          <strong>Word Box:</strong> ${gs.wordBox.map((w) => `<code style="margin-right:6px;">${esc(w)}</code>`).join("")}
        </div>
        ${gs.items
          .map((it) => {
            const val = p1.gapAns[it.num] || "";
            const ok = p1.gapChecked && val.trim().toLowerCase() === it.answer.toLowerCase();
            const bad = p1.gapChecked && !ok;
            return `
              <div class="q-block">
                <div style="margin-bottom:6px;"><strong>${it.num}.</strong> ${esc(it.prompt)}</div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <input type="text" class="input" style="max-width:260px;" data-p1-gap-in="${it.num}" value="${esc(val)}" placeholder="Nhập từ phù hợp..." ${p1.gapChecked ? "disabled" : ""} />
                  ${ok ? '<span class="badge badge-done">✓ Đúng</span>' : ""}
                  ${bad ? `<span class="badge badge-error">Đáp án: ${esc(it.answer)}</span>` : ""}
                </div>
              </div>
            `;
          })
          .join("")}
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="p1-gap-check" ${p1.gapChecked ? "disabled" : ""}>Chấm điểm</button>
          <button type="button" class="btn" id="p1-gap-reset">Làm lại</button>
          ${p1.gapChecked ? `<span class="badge badge-done">Đúng ${okCount} / ${gs.items.length}</span>` : ""}
        </div>
      `;
    }

    function renderAbcd() {
      if (!p1.abcdPool.length) initAbcdPool();
      let okCount = 0;
      if (p1.abcdChecked) {
        p1.abcdPool.forEach((it) => {
          if (p1.abcdAns[it.id] === it.answer) okCount++;
        });
      }

      return `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
          <span class="badge">Ngân hàng ${D.part1.abcdItems.length} câu · Đang làm bộ 10 câu ngẫu nhiên</span>
          <button type="button" class="btn btn-sm" id="p1-abcd-new">Bộ 10 câu mới</button>
        </div>
        ${p1.abcdPool
          .map((it, idx) => {
            const picked = p1.abcdAns[it.id];
            return `
              <div class="q-block">
                <div style="margin-bottom:8px;"><strong>Câu ${idx + 1}:</strong> ${esc(it.question)}</div>
                <div class="option-list" style="grid-template-columns:repeat(2,minmax(0,1fr));">
                  ${Object.entries(it.options)
                    .map(([k, txt]) => {
                      let cls = "option-btn";
                      if (p1.abcdChecked) {
                        if (k === it.answer) cls += " correct";
                        else if (k === picked) cls += " wrong";
                      } else if (picked === k) {
                        cls += " selected";
                      }
                      return `<button type="button" class="${cls}" data-p1-abcd="${esc(it.id)}" data-opt="${k}" ${p1.abcdChecked ? "disabled" : ""}><strong>${k}.</strong> ${esc(txt)}</button>`;
                    })
                    .join("")}
                </div>
              </div>
            `;
          })
          .join("")}
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="p1-abcd-check" ${p1.abcdChecked ? "disabled" : ""}>Chấm điểm</button>
          ${p1.abcdChecked ? `<span class="badge badge-done">Đúng ${okCount} / ${p1.abcdPool.length}</span>` : ""}
        </div>
      `;
    }

    function renderTyping() {
      if (!p1.typeItems.length) initTyping();
      if (p1.typeIdx >= p1.typeItems.length) {
        return `
          <div class="card" style="text-align:center;">
            <h3 style="margin-top:0;">Hoàn thành lượt Gõ chính tả (10 thuật ngữ)!</h3>
            <p style="font-size:1.25rem;font-weight:700;color:var(--accent);">${p1.typeScore} / ${p1.typeItems.length} chính xác</p>
            <button type="button" class="btn btn-primary" id="p1-type-restart">Làm bộ 10 từ mới</button>
          </div>
        `;
      }
      const cur = p1.typeItems[p1.typeIdx];
      const ok = p1.typeChecked && p1.typeInput.trim().toLowerCase() === cur.term.toLowerCase();
      return `
        <div style="max-width:680px;margin:0 auto;">
          <div style="display:flex;justify-content:space-between;margin-bottom:10px;">
            <span class="badge">Câu ${p1.typeIdx + 1} / ${p1.typeItems.length} · Unit ${cur.unit}</span>
            <span class="badge badge-done">Đúng: ${p1.typeScore}</span>
          </div>
          <div class="q-block">
            <div style="font-weight:600;font-size:1.05rem;margin-bottom:8px;">${esc(cur.definition)}</div>
            <div style="color:var(--ink-secondary);font-size:0.9rem;margin-bottom:12px;">Nghĩa tiếng Việt: ${esc(cur.vi)}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input type="text" class="input" id="p1-type-input" value="${esc(p1.typeInput)}" placeholder="Gõ chính xác thuật ngữ tiếng Anh..." style="max-width:340px;" ${p1.typeChecked ? "disabled" : ""} />
              ${
                !p1.typeChecked
                  ? `<button type="button" class="btn btn-primary" id="p1-type-check">Kiểm tra</button>`
                  : `<button type="button" class="btn btn-primary" id="p1-type-next">Câu tiếp theo →</button>`
              }
            </div>
            ${
              p1.typeChecked
                ? `<div class="alert ${ok ? "alert-done" : "alert-error"}" style="margin-top:10px;">
                    ${ok ? `✓ Chính xác: <strong>${esc(cur.term)}</strong>` : `✕ Chưa đúng. Đáp án: <strong>${esc(cur.term)}</strong>`}
                   </div>`
                : ""
            }
          </div>
        </div>
      `;
    }

    function renderWrong() {
      const bank = getState().wrongBank || [];
      if (!bank.length) {
        return `<div class="alert alert-done">Hiện chưa có câu sai nào cần ôn lại.</div>`;
      }
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <strong>Danh sách câu sai (${bank.length})</strong>
          <button type="button" class="btn btn-sm" id="p1-clear-wrong">Xóa tất cả</button>
        </div>
        ${bank
          .map(
            (w) => `
              <div class="q-block">
                <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
                  <div>
                    <span class="badge">${esc(w.kind)}</span>
                    <div style="margin-top:6px;">${esc(w.prompt)}</div>
                    <div style="margin-top:4px;color:var(--success);font-weight:600;">Đáp án: ${esc(w.answer)}</div>
                  </div>
                  <button type="button" class="btn btn-sm" data-p1-rm-wrong="${esc(w.id)}">Đã thuộc</button>
                </div>
              </div>
            `
          )
          .join("")}
      `;
    }

    function render() {
      const s = getState();
      let content = "";
      if (p1.sub === "matchup") content = renderMatchup();
      else if (p1.sub === "gaps") content = renderGaps();
      else if (p1.sub === "abcd") content = renderAbcd();
      else if (p1.sub === "typing") content = renderTyping();
      else content = renderWrong();

      return `
        <div class="section-header">
          <div>
            <h1 class="section-title">Luyện Thuật Ngữ Kinh Doanh</h1>
          </div>
        </div>
        <div class="card">
          <div class="sub-tabs">
            <button type="button" class="sub-tab ${p1.sub === "matchup" ? "active" : ""}" data-p1sub="matchup">Match-up (12 bảng)</button>
            <button type="button" class="sub-tab ${p1.sub === "gaps" ? "active" : ""}" data-p1sub="gaps">Fill in Gaps (6 bài)</button>
            <button type="button" class="sub-tab ${p1.sub === "abcd" ? "active" : ""}" data-p1sub="abcd">Trắc nghiệm ABCD (120 câu)</button>
            <button type="button" class="sub-tab ${p1.sub === "typing" ? "active" : ""}" data-p1sub="typing">Gõ chính tả</button>
            <button type="button" class="sub-tab ${p1.sub === "wrong" ? "active" : ""}" data-p1sub="wrong">Câu sai (${(s.wrongBank || []).length})</button>
          </div>
          ${content}
        </div>
      `;
    }

    function handleClick(t, reRender) {
      if (t.matches("[data-p1sub]")) {
        p1.sub = t.dataset.p1sub;
        reRender();
        return true;
      }
      if (t.matches("[data-p1-mu]")) {
        p1.muIdx = Number(t.dataset.p1Mu);
        p1.muAns = {};
        p1.muChecked = false;
        p1.muShuffledDefs = null;
        reRender();
        return true;
      }
      if (t.id === "p1-mu-check") {
        const data = getMatchupData();
        p1.muChecked = true;
        data.items.forEach((it) => {
          const ok = p1.muAns[it.num] === it.answer;
          if (!ok) {
            const def = data.definitions.find((d) => d.letter === it.answer);
            addWrongItem({
              id: `mu-${it.vocabId || it.term}`,
              kind: "Match-up",
              prompt: it.term,
              answer: `${it.answer}. ${def ? def.text : ""}`,
            });
          }
        });
        saveState();
        reRender();
        return true;
      }
      if (t.id === "p1-mu-reset") {
        reshuffleMatchup();
        reRender();
        return true;
      }
      if (t.matches("[data-p1-gapset]")) {
        p1.gapIdx = Number(t.dataset.p1Gapset);
        p1.gapAns = {};
        p1.gapChecked = false;
        reRender();
        return true;
      }
      if (t.id === "p1-gap-check") {
        const gs = D.part1.gapSets[p1.gapIdx] || D.part1.gapSets[0];
        p1.gapChecked = true;
        gs.items.forEach((it) => {
          const val = (p1.gapAns[it.num] || "").trim().toLowerCase();
          if (val !== it.answer.toLowerCase()) {
            addWrongItem({
              id: `gap-${gs.id}-${it.num}`,
              kind: "Fill in Gaps",
              prompt: it.prompt,
              answer: it.answer,
            });
          }
        });
        saveState();
        reRender();
        return true;
      }
      if (t.id === "p1-gap-reset") {
        p1.gapAns = {};
        p1.gapChecked = false;
        reRender();
        return true;
      }
      if (t.id === "p1-abcd-new") {
        initAbcdPool();
        reRender();
        return true;
      }
      if (t.matches("[data-p1-abcd]") && !p1.abcdChecked) {
        p1.abcdAns[t.dataset.p1Abcd] = t.dataset.opt;
        reRender();
        return true;
      }
      if (t.id === "p1-abcd-check") {
        p1.abcdChecked = true;
        p1.abcdPool.forEach((it) => {
          if (p1.abcdAns[it.id] !== it.answer) {
            addWrongItem({
              id: `abcd-${it.id}`,
              kind: "ABCD",
              prompt: it.question,
              answer: `${it.answer}. ${it.options[it.answer]}`,
            });
          }
        });
        saveState();
        reRender();
        return true;
      }
      if (t.id === "p1-type-check") {
        const cur = p1.typeItems[p1.typeIdx];
        p1.typeChecked = true;
        const ok = p1.typeInput.trim().toLowerCase() === cur.term.toLowerCase();
        if (ok) p1.typeScore++;
        else addWrongItem({ id: `type-${cur.id}`, kind: "Gõ chính tả", prompt: cur.definition, answer: cur.term });
        saveState();
        reRender();
        return true;
      }
      if (t.id === "p1-type-next") {
        p1.typeIdx++;
        p1.typeInput = "";
        p1.typeChecked = false;
        reRender();
        return true;
      }
      if (t.id === "p1-type-restart") {
        initTyping();
        reRender();
        return true;
      }
      if (t.matches("[data-p1-rm-wrong]")) {
        removeWrongItem(t.dataset.p1RmWrong);
        reRender();
        return true;
      }
      if (t.id === "p1-clear-wrong") {
        getState().wrongBank = [];
        saveState();
        showToast("Đã xóa danh sách câu sai.");
        reRender();
        return true;
      }
      return false;
    }

    function handleChange(t) {
      if (t.matches("[data-p1-mu-q]")) {
        p1.muAns[Number(t.dataset.p1MuQ)] = t.value;
        return true;
      }
      return false;
    }

    function handleInput(t) {
      if (t.matches("[data-p1-gap-in]")) {
        p1.gapAns[Number(t.dataset.p1GapIn)] = t.value;
        return true;
      }
      if (t.id === "p1-type-input") {
        p1.typeInput = t.value;
        return true;
      }
      return false;
    }

    function handleKeydown(e, reRender) {
      if (p1.sub === "typing" && e.key === "Enter" && document.activeElement?.id === "p1-type-input") {
        e.preventDefault();
        if (!p1.typeChecked) {
          document.getElementById("p1-type-check")?.click();
        } else {
          document.getElementById("p1-type-next")?.click();
        }
        return true;
      }
      return false;
    }

    function openWrongTab() {
      p1.sub = "wrong";
    }

    return { render, handleClick, handleChange, handleInput, handleKeydown, openWrongTab };
  }

  window.Part1Master = { create: createPart1Master };
})();

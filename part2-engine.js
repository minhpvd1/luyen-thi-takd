(() => {
  "use strict";

  function createPart2Master(D, getState, saveState, helpers) {
    const { esc, showToast } = helpers;

    const p2 = {
      unitIdx: 0,
      pinPassage: false,
      userAns: {},
      tfPick: {},
      revOpen: {},
    };

    function render() {
      const s = getState();
      const totalQ = D.part2.readingUnits.reduce((a, u) => a + u.questions.length, 0);
      const doneQ = Object.keys(s.readingDone || {}).filter((k) => s.readingDone[k]).length;
      const unit = D.part2.readingUnits[p2.unitIdx] || D.part2.readingUnits[0];

      const pills = D.part2.readingUnits
        .map((u, idx) => {
          const uDone = u.questions.filter((q) => s.readingDone[`${u.id}-q${q.num}`]).length;
          const pct = Math.round((uDone / u.questions.length) * 100);
          const cls = pct >= 80 ? "unit-pill high" : pct > 0 ? "unit-pill mid" : "unit-pill low";
          const label = u.title.split(":")[0].replace("UNIT ", "U");
          return `<button type="button" class="${cls} ${p2.unitIdx === idx ? "selected" : ""}" data-p2-unit="${idx}">${esc(label)} · ${uDone}/${u.questions.length}</button>`;
        })
        .join("");

      return `
        <div class="section-header">
          <div>
            <h1 class="section-title">Đọc Hiểu Tiếng Anh Kinh Doanh</h1>
          </div>
        </div>

        <div class="p1-master-bar">
          <div class="p1-stat-chips">
            <span class="badge">${D.part2.readingUnits.length} bài đọc · ${totalQ} câu hỏi</span>
            <span class="badge badge-done">Đã hoàn thành: ${doneQ} / ${totalQ}</span>
          </div>
          <div class="p1-heatmap">${pills}</div>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
            <div>
              <strong style="font-size:1.05rem;">${esc(unit.title)}</strong>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm ${p2.pinPassage ? "btn-primary" : ""}" id="p2-pin-passage">${p2.pinPassage ? "📌 Đang ghim bài đọc" : "📌 Ghim bài đọc"}</button>
            </div>
          </div>

          <div class="passage-box ${p2.pinPassage ? "pinned" : ""}" id="p2-passage-box">${esc(unit.passage)}</div>
          ${unit.questions
                .map((q) => {
                  const k = `${unit.id}-q${q.num}`;
                  const userVal = p2.userAns[k] || "";
                  const tfVal = p2.tfPick[k] || "";
                  const rev = !!p2.revOpen[k];
                  const done = !!s.readingDone[k];
                  return `
                    <div class="q-block">
                      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:8px;">
                        <div>
                          <strong>Câu ${q.num}:</strong> ${esc(q.prompt)}
                          ${q.isTF ? '<span class="badge" style="margin-left:6px;">True / False &amp; Explain</span>' : ""}
                        </div>
                        <button type="button" class="btn btn-sm ${done ? "btn-done" : ""}" data-p2-done="${esc(k)}">
                          ${done ? "✓ Đã làm" : "Đánh dấu"}
                        </button>
                      </div>

                      ${
                        q.isTF
                          ? `<div style="display:flex;gap:8px;margin-bottom:8px;">
                              <button type="button" class="btn btn-sm ${tfVal === "TRUE" ? "btn-primary" : ""}" data-p2-tf="${esc(k)}" data-val="TRUE">TRUE</button>
                              <button type="button" class="btn btn-sm ${tfVal === "FALSE" ? "btn-primary" : ""}" data-p2-tf="${esc(k)}" data-val="FALSE">FALSE</button>
                            </div>`
                          : ""
                      }

                      <textarea class="textarea" rows="2" data-p2-ans="${esc(k)}" placeholder="Tự đọc bài và viết câu trả lời của bạn (bằng tiếng Anh)...">${esc(userVal)}</textarea>

                      <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-sm" data-p2-rev="${esc(k)}">${rev ? "Ẩn đáp án tham khảo" : "Xem đáp án tham khảo"}</button>
                      </div>

                      ${
                        rev
                          ? `<div class="answer-reveal">
                              <strong>Đáp án tham khảo:</strong> ${esc(q.answer)}
                            </div>`
                          : ""
                      }
                    </div>
                  `;
                })
                .join("")}
        </div>
      `;
    }

    function handleClick(t, reRender) {
      if (t.matches("[data-p2-unit]")) {
        p2.unitIdx = Number(t.dataset.p2Unit);
        reRender();
        return true;
      }
      if (t.id === "p2-pin-passage") {
        p2.pinPassage = !p2.pinPassage;
        reRender();
        return true;
      }
      if (t.matches("[data-p2-tf]")) {
        p2.tfPick[t.dataset.p2Tf] = t.dataset.val;
        reRender();
        return true;
      }
      if (t.matches("[data-p2-done]")) {
        const k = t.dataset.p2Done;
        const s = getState();
        s.readingDone[k] = !s.readingDone[k];
        saveState();
        reRender();
        return true;
      }
      if (t.matches("[data-p2-rev]")) {
        const k = t.dataset.p2Rev;
        p2.revOpen[k] = !p2.revOpen[k];
        reRender();
        return true;
      }
      return false;
    }

    function handleInput(t) {
      if (t.matches("[data-p2-ans]")) {
        p2.userAns[t.dataset.p2Ans] = t.value;
        return true;
      }
      return false;
    }

    return { render, handleClick, handleInput };
  }

  window.Part2Master = { create: createPart2Master };
})();

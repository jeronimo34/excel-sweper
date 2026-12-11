(() => {
  const presets = {
    small: { size: 9, mines: 10 },
    medium: { size: 12, mines: 22 },
    large: { size: 15, mines: 38 },
  };
  const boardElement = document.querySelector("#board");
  const statusElement = document.querySelector("#status");
  const timerElement = document.querySelector("#timer");
  const flagsElement = document.querySelector("#flags");
  const bestElement = document.querySelector("#best-time");
  const nameBox = document.querySelector("#name-box");
  const formulaBox = document.querySelector("#formula-box");
  const levelSelect = document.querySelector("#level");
  const gameView = document.querySelector("#game-view");
  const workView = document.querySelector("#work-view");
  const disguiseButton = document.querySelector("#disguise-button");
  const sheetName = document.querySelector("#sheet-name");

  let size;
  let mineCount;
  let cells;
  let started;
  let finished;
  let masked = false;
  let seconds = 0;
  let timerId;

  const indexOf = (row, column) => row * size + column;
  const neighbors = (row, column) => {
    const result = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const y = row + dy;
        const x = column + dx;
        if ((dx || dy) && y >= 0 && y < size && x >= 0 && x < size) {
          result.push(cells[indexOf(y, x)]);
        }
      }
    }
    return result;
  };

  function formatTime(value) {
    return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  }

  function updateTimer() {
    timerElement.textContent = formatTime(seconds);
  }

  function getBestTime() {
    try {
      const saved = Number(localStorage.getItem(`excel-sweeper-best-${levelSelect.value}`));
      return Number.isFinite(saved) && saved > 0 ? saved : null;
    } catch (error) {
      console.warn("ベストタイムを読み込めませんでした。", error);
      return null;
    }
  }

  function updateBestTime() {
    const best = getBestTime();
    bestElement.textContent = best ? formatTime(best) : "--:--";
  }

  function makeBoard() {
    const preset = presets[levelSelect.value];
    size = preset.size;
    mineCount = preset.mines;
    cells = Array.from({ length: size * size }, (_, id) => ({
      id,
      mine: false,
      adjacent: 0,
      revealed: false,
      flagged: false,
      exit: false,
    }));
    started = false;
    finished = false;
    seconds = 0;
    clearInterval(timerId);
    updateTimer();
    flagsElement.textContent = String(mineCount).padStart(2, "0");
    statusElement.textContent = "出口を探そう。数字は隣接する罠の数です。";
    nameBox.textContent = "A1";
    formulaBox.textContent = "探索するセルを選択してください";
    updateBestTime();
    renderBoard();
  }

  function placeMines(firstCell) {
    const safeCells = new Set([firstCell.id, ...neighbors(
      Math.floor(firstCell.id / size), firstCell.id % size,
    ).map((cell) => cell.id)]);
    const possible = cells.filter((cell) => !safeCells.has(cell.id));
    for (let i = possible.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [possible[i], possible[j]] = [possible[j], possible[i]];
    }
    for (const cell of possible.slice(0, mineCount)) cell.mine = true;
    const safe = cells.filter((cell) => !cell.mine);
    safe[Math.floor(Math.random() * safe.length)].exit = true;
    for (const cell of cells) {
      const row = Math.floor(cell.id / size);
      const column = cell.id % size;
      cell.adjacent = neighbors(row, column).filter((neighbor) => neighbor.mine).length;
    }
    started = true;
    timerId = setInterval(() => {
      if (!masked && !finished) {
        seconds += 1;
        updateTimer();
      }
    }, 1000);
  }

  function columnName(column) {
    let name = "";
    for (let number = column + 1; number > 0; number = Math.floor((number - 1) / 26)) {
      name = String.fromCharCode(65 + ((number - 1) % 26)) + name;
    }
    return name;
  }

  function renderBoard() {
    const head = document.createElement("thead");
    const headerRow = document.createElement("tr");
    const corner = document.createElement("th");
    corner.className = "corner";
    headerRow.append(corner);
    for (let column = 0; column < size; column += 1) {
      const th = document.createElement("th");
      th.textContent = columnName(column);
      headerRow.append(th);
    }
    head.append(headerRow);
    const body = document.createElement("tbody");
    for (let row = 0; row < size; row += 1) {
      const tr = document.createElement("tr");
      const rowHeader = document.createElement("th");
      rowHeader.textContent = String(row + 1);
      tr.append(rowHeader);
      for (let column = 0; column < size; column += 1) {
        const cell = cells[indexOf(row, column)];
        const td = document.createElement("td");
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.cell = String(cell.id);
        button.setAttribute("aria-label", cellLabel(cell, row, column));
        if (cell.revealed) {
          button.classList.add("revealed");
          if (cell.mine) {
            button.classList.add("mine");
            button.textContent = "×";
          } else if (cell.exit) {
            button.classList.add("exit");
            button.textContent = "出口";
          } else if (cell.adjacent) {
            button.classList.add(`number-${cell.adjacent}`);
            button.textContent = String(cell.adjacent);
          } else {
            button.classList.add("empty");
          }
        } else if (cell.flagged) {
          button.classList.add("flagged");
          button.textContent = "⚑";
        } else {
          button.textContent = "";
        }
        button.addEventListener("click", () => reveal(cell));
        button.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          toggleFlag(cell);
        });
        td.append(button);
        tr.append(td);
      }
      body.append(tr);
    }
    boardElement.replaceChildren(head, body);
  }

  function cellLabel(cell, row, column) {
    const position = `${columnName(column)}${row + 1}`;
    if (cell.flagged) return `${position}: 旗`;
    if (!cell.revealed) return `${position}: 未探索`;
    if (cell.mine) return `${position}: 罠`;
    if (cell.exit) return `${position}: 出口`;
    return `${position}: ${cell.adjacent ? `隣接する罠 ${cell.adjacent} 個` : "安全"}`;
  }

  function reveal(cell) {
    if (finished || masked || cell.flagged || cell.revealed) return;
    if (!started) placeMines(cell);
    cell.revealed = true;
    const row = Math.floor(cell.id / size);
    const column = cell.id % size;
    nameBox.textContent = `${columnName(column)}${row + 1}`;

    if (cell.mine) {
      finished = true;
      clearInterval(timerId);
      cells.filter((item) => item.mine).forEach((item) => { item.revealed = true; });
      statusElement.textContent = "罠にかかった！「新しい探索」でもう一度。";
      formulaBox.textContent = "探索終了 - 罠を発見";
    } else if (cell.exit) {
      finishGame();
    } else {
      formulaBox.textContent = cell.adjacent ? `周囲に罠が ${cell.adjacent} 個あります` : "周囲に罠はありません";
      if (cell.adjacent === 0) floodReveal(cell);
      if (cells.every((item) => item.mine || item.revealed)) finishGame();
    }
    renderBoard();
  }

  function floodReveal(origin) {
    const queue = [origin];
    while (queue.length) {
      const current = queue.pop();
      const row = Math.floor(current.id / size);
      const column = current.id % size;
      for (const neighbor of neighbors(row, column)) {
        if (neighbor.revealed || neighbor.flagged || neighbor.mine) continue;
        neighbor.revealed = true;
        if (!neighbor.adjacent) queue.push(neighbor);
      }
    }
  }

  function toggleFlag(cell) {
    if (finished || masked || cell.revealed) return;
    if (!cell.flagged && cells.filter((item) => item.flagged).length >= mineCount) return;
    cell.flagged = !cell.flagged;
    const remaining = mineCount - cells.filter((item) => item.flagged).length;
    flagsElement.textContent = String(remaining).padStart(2, "0");
    const row = Math.floor(cell.id / size);
    const column = cell.id % size;
    nameBox.textContent = `${columnName(column)}${row + 1}`;
    formulaBox.textContent = cell.flagged ? "旗を立てました" : "旗を外しました";
    renderBoard();
  }

  function finishGame() {
    finished = true;
    clearInterval(timerId);
    statusElement.textContent = "脱出成功！おめでとう。";
    formulaBox.textContent = "探索完了 - 出口を発見";
    const best = getBestTime();
    if (!best || seconds < best) {
      try {
        localStorage.setItem(`excel-sweeper-best-${levelSelect.value}`, String(seconds));
      } catch (error) {
        console.warn("ベストタイムを保存できませんでした。", error);
      }
      updateBestTime();
    }
  }

  function toggleWorkView() {
    masked = !masked;
    gameView.hidden = masked;
    workView.hidden = !masked;
    disguiseButton.textContent = masked ? "探索に戻る" : "業務画面";
    sheetName.textContent = masked ? "プロジェクト進捗" : "探索記録";
  }

  document.querySelector("#new-game").addEventListener("click", makeBoard);
  levelSelect.addEventListener("change", makeBoard);
  disguiseButton.addEventListener("click", toggleWorkView);
  makeBoard();
})();

(() => {
  const presets = {
    small: { size: 9, mines: 10, enemies: 6, herbs: 2, maxEnemyLevel: 2 },
    medium: { size: 12, mines: 22, enemies: 12, herbs: 3, maxEnemyLevel: 3 },
    large: { size: 15, mines: 38, enemies: 20, herbs: 4, maxEnemyLevel: 4 },
  };
  const enemyTypes = [
    { name: "スライム", level: 1 },
    { name: "コウモリ", level: 1 },
    { name: "ゴブリン", level: 2 },
    { name: "オーク", level: 3 },
    { name: "ワイバーン", level: 4 },
  ];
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
  const heroNameElement = document.querySelector("#hero-name");
  const healthElement = document.querySelector("#health");
  const experienceElement = document.querySelector("#experience");
  const battleLogElement = document.querySelector("#battle-log");
  const flagModeButton = document.querySelector("#flag-mode");

  let size;
  let mineCount;
  let cells;
  let player;
  let started;
  let finished;
  let masked = false;
  let flagMode = false;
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
      const value = localStorage.getItem(`dragon-sweeper-best-${levelSelect.value}`);
      const saved = Number(value);
      return value !== null && Number.isFinite(saved) && saved >= 0 ? saved : null;
    } catch (error) {
      console.warn("最短記録を読み込めませんでした。", error);
      return null;
    }
  }

  function updateBestTime() {
    const best = getBestTime();
    bestElement.textContent = best === null ? "--:--" : formatTime(best);
  }

  function updatePlayer() {
    heroNameElement.textContent = `探索者 (${player.level})`;
    healthElement.textContent = `${player.hp}/${player.maxHp}`;
    experienceElement.textContent = `${player.experience}/${player.nextExperience}`;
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
      enemy: null,
      herb: false,
    }));
    player = {
      level: 1,
      hp: 18,
      maxHp: 18,
      attack: 3,
      experience: 0,
      nextExperience: 3,
    };
    started = false;
    finished = false;
    flagMode = false;
    flagModeButton.setAttribute("aria-pressed", "false");
    flagModeButton.textContent = "旗モード: OFF";
    seconds = 0;
    clearInterval(timerId);
    updateTimer();
    updatePlayer();
    flagsElement.textContent = String(mineCount).padStart(2, "0");
    statusElement.textContent = "ドラゴンの討伐が目標です。数値は周囲8マスの罠の数です。";
    battleLogElement.textContent = "戦闘記録: 未発生";
    nameBox.textContent = "A1";
    formulaBox.textContent = "セルを選択してください";
    updateBestTime();
    renderBoard();
  }

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function placeMines(firstCell) {
    const firstRow = Math.floor(firstCell.id / size);
    const firstColumn = firstCell.id % size;
    const safeStart = new Set([
      firstCell.id,
      ...neighbors(firstRow, firstColumn).map((cell) => cell.id),
    ]);
    const possible = shuffle(cells.filter((cell) => !safeStart.has(cell.id)));
    for (const cell of possible.slice(0, mineCount)) cell.mine = true;

    const safeCells = cells.filter((cell) => !cell.mine);
    const exitCandidates = safeCells.filter((cell) => !safeStart.has(cell.id));
    const exit = exitCandidates[Math.floor(Math.random() * exitCandidates.length)];
    exit.exit = true;
    const available = shuffle(safeCells.filter(
      (cell) => !cell.exit && !safeStart.has(cell.id),
    ));
    const preset = presets[levelSelect.value];
    const availableTypes = enemyTypes.filter((enemy) => enemy.level <= preset.maxEnemyLevel);
    for (let i = 0; i < preset.enemies; i += 1) {
      const cell = available[i];
      const enemy = availableTypes[Math.floor(Math.random() * availableTypes.length)];
      cell.enemy = { ...enemy, defeated: false };
    }
    const herbCells = available.slice(preset.enemies, preset.enemies + preset.herbs);
    for (const cell of herbCells) cell.herb = true;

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
            button.classList.add("trap");
            button.textContent = "罠";
          } else if (cell.exit) {
            button.classList.add("boss");
            button.textContent = `ドラゴン\n(${cell.bossLevel})`;
          } else if (cell.enemy) {
            button.classList.add("enemy");
            if (cell.enemy.defeated) button.classList.add("defeated");
            button.textContent = `${cell.enemy.name}\n(${cell.enemy.level})`;
          } else if (cell.herb) {
            button.classList.add("herb");
            button.textContent = "薬草";
          } else if (cell.adjacent) {
            button.classList.add(`number-${cell.adjacent}`);
            button.textContent = String(cell.adjacent);
          } else {
            button.classList.add("empty");
          }
        } else if (cell.flagged) {
          button.classList.add("flagged");
          button.textContent = "⚑";
        }
        button.addEventListener("click", () => {
          if (flagMode) toggleFlag(cell);
          else reveal(cell);
        });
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
    if (cell.exit) return `${position}: ドラゴン (${cell.bossLevel})`;
    if (cell.enemy) {
      return `${position}: ${cell.enemy.name} (${cell.enemy.level})${cell.enemy.defeated ? " 討伐済み" : ""}`;
    }
    if (cell.herb) return `${position}: 薬草`;
    return `${position}: ${cell.adjacent ? `周囲の罠 ${cell.adjacent} 個` : "安全"}`;
  }

  function setSelectedCell(cell) {
    const row = Math.floor(cell.id / size);
    const column = cell.id % size;
    nameBox.textContent = `${columnName(column)}${row + 1}`;
  }

  function gameOver(message) {
    finished = true;
    clearInterval(timerId);
    statusElement.textContent = message;
    formulaBox.textContent = "探索終了";
    cells.filter((cell) => cell.mine).forEach((cell) => { cell.revealed = true; });
  }

  function finishGame() {
    finished = true;
    clearInterval(timerId);
    statusElement.textContent = "ドラゴンを討伐。探索を完了しました。";
    formulaBox.textContent = "探索完了";
    const best = getBestTime();
    if (best === null || seconds < best) {
      try {
        localStorage.setItem(`dragon-sweeper-best-${levelSelect.value}`, String(seconds));
      } catch (error) {
        console.warn("最短記録を保存できませんでした。", error);
      }
      updateBestTime();
    }
  }

  function resolveBattle(enemy, isBoss = false) {
    const enemyMaxHp = isBoss ? 12 + enemy.level * 2 : 2 + enemy.level * 2;
    let enemyHp = enemyMaxHp;
    let damageTaken = 0;
    while (enemyHp > 0 && player.hp > 0) {
      enemyHp -= player.attack;
      if (enemyHp > 0) {
        const damage = isBoss
          ? Math.max(2, Math.ceil(enemy.level / 2) - Math.floor((player.level - 1) / 3))
          : Math.max(1, enemy.level - Math.floor((player.level - 1) / 3));
        damageTaken += damage;
        player.hp = Math.max(0, player.hp - damage);
      }
    }
    if (player.hp <= 0) {
      updatePlayer();
      battleLogElement.textContent = `${enemy.name} (${enemy.level}) に敗北。`;
      gameOver("HPが0になりました。新しい探索を開始してください。");
      return false;
    }

    if (isBoss) {
      updatePlayer();
      battleLogElement.textContent = `ドラゴン (${enemy.level}) を討伐。`;
      return true;
    }

    player.experience += enemy.level;
    const levelUps = [];
    while (player.experience >= player.nextExperience) {
      player.experience -= player.nextExperience;
      player.level += 1;
      player.nextExperience = player.level * 3;
      player.maxHp += 4;
      player.hp = Math.min(player.maxHp, player.hp + 4);
      player.attack += 1;
      levelUps.push(player.level);
    }
    updatePlayer();
    const gainedLevels = levelUps.length ? ` レベル上昇 (${levelUps.join(", ")})。` : "";
    battleLogElement.textContent = `${enemy.name} (${enemy.level}) を討伐。経験値 +${enemy.level}。${gainedLevels}`;
    statusElement.textContent = "敵を討伐。出口を探索してください。";
    formulaBox.textContent = `戦闘結果: HP -${damageTaken}、経験値 +${enemy.level}`;
    return true;
  }

  function resolveCellEvent(cell) {
    if (cell.enemy && !cell.enemy.defeated) {
      if (!resolveBattle(cell.enemy)) return;
      cell.enemy.defeated = true;
    }
    if (finished) return;
    if (cell.herb && !cell.herbCollected) {
      cell.herbCollected = true;
      const recovered = Math.min(5, player.maxHp - player.hp);
      player.hp += recovered;
      updatePlayer();
      battleLogElement.textContent = `薬草を取得。HP +${recovered}。`;
      statusElement.textContent = "薬草を取得。HPが回復しました。";
    }
    if (cell.exit) {
      cell.bossLevel = Math.max(3, player.level + 2);
      if (resolveBattle({ name: "ドラゴン", level: cell.bossLevel }, true)) {
        cell.bossDefeated = true;
        finishGame();
      }
    }
  }

  function floodReveal(origin) {
    const queue = [origin];
    while (queue.length && !finished) {
      const current = queue.pop();
      const row = Math.floor(current.id / size);
      const column = current.id % size;
      for (const neighbor of neighbors(row, column)) {
        if (
          neighbor.revealed || neighbor.flagged || neighbor.mine
          || neighbor.enemy || neighbor.herb || neighbor.exit
        ) continue;
        neighbor.revealed = true;
        if (!neighbor.adjacent) queue.push(neighbor);
      }
    }
  }

  function reveal(cell) {
    if (finished || masked || cell.flagged || cell.revealed) return;
    if (!started) placeMines(cell);
    cell.revealed = true;
    setSelectedCell(cell);

    if (cell.mine) {
      const damage = 5;
      player.hp = Math.max(0, player.hp - damage);
      updatePlayer();
      battleLogElement.textContent = `罠を発見。HP -${damage}。`;
      formulaBox.textContent = `罠に接触。HP -${damage}`;
      if (player.hp <= 0) gameOver("HPが0になりました。新しい探索を開始してください。");
      else statusElement.textContent = "罠に接触。HPが減少しました。";
    } else {
      resolveCellEvent(cell);
      if (!finished && !cell.enemy && !cell.herb && !cell.exit && cell.adjacent === 0) {
        floodReveal(cell);
      }
      if (!finished) {
        if (cell.enemy) formulaBox.textContent = `${cell.enemy.name} (${cell.enemy.level})`;
        else if (cell.exit) formulaBox.textContent = `ドラゴン (${cell.bossLevel})`;
        else if (cell.herb) formulaBox.textContent = "薬草";
        else formulaBox.textContent = cell.adjacent
          ? `周囲の罠: ${cell.adjacent} 個`
          : "周囲に罠なし";
      }
    }

    if (!finished && cells.every((item) => item.mine || item.revealed)) finishGame();
    renderBoard();
  }

  function toggleFlag(cell) {
    if (finished || masked || cell.revealed) return;
    if (!cell.flagged && cells.filter((item) => item.flagged).length >= mineCount) return;
    cell.flagged = !cell.flagged;
    const remaining = mineCount - cells.filter((item) => item.flagged).length;
    flagsElement.textContent = String(remaining).padStart(2, "0");
    setSelectedCell(cell);
    formulaBox.textContent = cell.flagged ? "罠候補に旗を配置" : "旗を解除";
    renderBoard();
  }

  function toggleFlagMode() {
    if (finished || masked) return;
    flagMode = !flagMode;
    flagModeButton.setAttribute("aria-pressed", String(flagMode));
    flagModeButton.textContent = `旗モード: ${flagMode ? "ON" : "OFF"}`;
  }

  function toggleWorkView() {
    masked = !masked;
    gameView.hidden = masked;
    workView.hidden = !masked;
    disguiseButton.textContent = masked ? "探索に戻る" : "業務画面";
    sheetName.textContent = masked ? "プロジェクト進捗" : "討伐記録";
  }

  document.querySelector("#new-game").addEventListener("click", makeBoard);
  levelSelect.addEventListener("change", makeBoard);
  flagModeButton.addEventListener("click", toggleFlagMode);
  disguiseButton.addEventListener("click", toggleWorkView);
  makeBoard();
})();

document.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("app-root");

  const BOARD_SIZE = 4;
  const STORAGE_GAME_KEY = "gameState2048";
  const STORAGE_LEADERS_KEY = "leaders2048";

  // Состояние игры
  let board = [];
  let score = 0;
  let isGameOver = false;
  let isGameActive = true; // отключаем во время просмотра таблицы/оверлея
  let previousState = null; // { board, score }

  // Для анимации и управления мышью
  let isAnimating = false;
  let mouseDragStart = null;

  // DOM-элементы
  let scoreValueEl;
  let gridEl;
  let cells = [];
  let undoButton;
  let gameOverOverlay;
  let overlayMessage;
  let nameInput;
  let saveResultButton;
  let saveInfoText;
  let mobileControlsEl;
  let leaderboardSection;
  let leaderboardTableBody;

  function createEmptyBoard() {
    const arr = [];
    for (let i = 0; i < BOARD_SIZE; i++) {
      const row = [];
      for (let j = 0; j < BOARD_SIZE; j++) {
        row.push(0);
      }
      arr.push(row);
    }
    return arr;
  }

  function copyBoard(src) {
    return src.map(row => row.slice());
  }

  function getEmptyCells(b) {
    const empty = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (b[r][c] === 0) {
          empty.push({ row: r, col: c });
        }
      }
    }
    return empty;
  }

  function addRandomTiles(count) {
    const empty = getEmptyCells(board);
    if (empty.length === 0) return;

    let tilesToAdd = count;
    if (tilesToAdd > empty.length) {
      tilesToAdd = empty.length;
    }

    const positions = empty.slice();
    for (let i = 0; i < tilesToAdd; i++) {
      const posIndex = Math.floor(Math.random() * positions.length);
      const pos = positions.splice(posIndex, 1)[0];
      const value = Math.random() < 0.9 ? 2 : 4;
      board[pos.row][pos.col] = value;
    }
  }

  function boardsEqual(a, b) {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (a[r][c] !== b[r][c]) return false;
      }
    }
    return true;
  }

  function hasMoves(b) {
    // Есть пустая клетка
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (b[r][c] === 0) return true;
      }
    }
    // Есть соседние одинаковые
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const val = b[r][c];
        if (r + 1 < BOARD_SIZE && b[r + 1][c] === val) return true;
        if (c + 1 < BOARD_SIZE && b[r][c + 1] === val) return true;
      }
    }
    return false;
  }

  // Движение влево одной строки с построением карты перемещений
  function processLineLeft(lineValues, lineIndex, isRow) {
    const nonZero = [];
    for (let i = 0; i < BOARD_SIZE; i++) {
      const val = lineValues[i];
      if (val !== 0) {
        nonZero.push({
          index: i,
          value: val
        });
      }
    }

    const result = new Array(BOARD_SIZE).fill(0);
    const moves = [];
    let gained = 0;
    let targetPos = 0;

    let i = 0;
    while (i < nonZero.length) {
      const current = nonZero[i];
      if (i + 1 < nonZero.length && nonZero[i + 1].value === current.value) {
        const next = nonZero[i + 1];
        const mergedValue = current.value * 2;
        result[targetPos] = mergedValue;
        gained += mergedValue;

        const toRow = isRow ? lineIndex : targetPos;
        const toCol = isRow ? targetPos : lineIndex;

        // оба исходных тайла едут в одну клетку
        const from1Row = isRow ? lineIndex : current.index;
        const from1Col = isRow ? current.index : lineIndex;
        const from2Row = isRow ? lineIndex : next.index;
        const from2Col = isRow ? next.index : lineIndex;

        moves.push({
          fromRow: from1Row,
          fromCol: from1Col,
          toRow,
          toCol,
          value: current.value,
          merged: true
        });
        moves.push({
          fromRow: from2Row,
          fromCol: from2Col,
          toRow,
          toCol,
          value: next.value,
          merged: true
        });

        targetPos += 1;
        i += 2; // пропускаем второй
      } else {
        const toRow = isRow ? lineIndex : targetPos;
        const toCol = isRow ? targetPos : lineIndex;
        const fromRow = isRow ? lineIndex : current.index;
        const fromCol = isRow ? current.index : lineIndex;

        result[targetPos] = current.value;
        moves.push({
          fromRow,
          fromCol,
          toRow,
          toCol,
          value: current.value,
          merged: false
        });

        targetPos += 1;
        i += 1;
      }
    }

    return { line: result, gained, moves };
  }

  function moveBoard(currentBoard, direction) {
    const newBoard = createEmptyBoard();
    let totalGained = 0;
    const allMoves = [];

    if (direction === "left" || direction === "right") {
      for (let r = 0; r < BOARD_SIZE; r++) {
        const rowValues = [];
        for (let c = 0; c < BOARD_SIZE; c++) {
          rowValues.push(currentBoard[r][c]);
        }

        if (direction === "left") {
          const { line, gained, moves } = processLineLeft(rowValues, r, true);
          totalGained += gained;
          newBoard[r] = line;
          allMoves.push(...moves);
        } else {
          // right: разворачиваем, двигаем влево, разворачиваем обратно
          const reversed = rowValues.slice().reverse();
          const { line, gained, moves } = processLineLeft(reversed, r, true);
          totalGained += gained;

          // переворачиваем линию результата
          const finalLine = line.slice().reverse();
          newBoard[r] = finalLine;

          // инвертируем индексы перемещений
          moves.forEach(move => {
            const fromColReversed = BOARD_SIZE - 1 - move.fromCol;
            const toColReversed = BOARD_SIZE - 1 - move.toCol;
            allMoves.push({
              fromRow: move.fromRow,
              fromCol: fromColReversed,
              toRow: move.toRow,
              toCol: toColReversed,
              value: move.value,
              merged: move.merged
            });
          });
        }
      }
    } else {
      // up и down по столбцам
      for (let c = 0; c < BOARD_SIZE; c++) {
        const colValues = [];
        for (let r = 0; r < BOARD_SIZE; r++) {
          colValues.push(currentBoard[r][c]);
        }

        if (direction === "up") {
          const { line, gained, moves } = processLineLeft(colValues, c, false);
          totalGained += gained;

          for (let r = 0; r < BOARD_SIZE; r++) {
            newBoard[r][c] = line[r];
          }
          allMoves.push(...moves);
        } else {
          // down: разворачиваем столбец, двигаем, разворачиваем обратно
          const reversed = colValues.slice().reverse();
          const { line, gained, moves } = processLineLeft(reversed, c, false);
          totalGained += gained;

          const finalCol = line.slice().reverse();
          for (let r = 0; r < BOARD_SIZE; r++) {
            newBoard[r][c] = finalCol[r];
          }

          moves.forEach(move => {
            const fromRowReversed = BOARD_SIZE - 1 - move.fromRow;
            const toRowReversed = BOARD_SIZE - 1 - move.toRow;
            allMoves.push({
              fromRow: fromRowReversed,
              fromCol: move.fromCol,
              toRow: toRowReversed,
              toCol: move.toCol,
              value: move.value,
              merged: move.merged
            });
          });
        }
      }
    }

    const moved = !boardsEqual(currentBoard, newBoard);
    return { board: newBoard, gained: totalGained, moved, moves: allMoves };
  }

  // LocalStorage

  function saveGameState() {
    const state = {
      board,
      score,
      isGameOver
    };
    localStorage.setItem(STORAGE_GAME_KEY, JSON.stringify(state));
  }

  function loadGameState() {
    const raw = localStorage.getItem(STORAGE_GAME_KEY);
    if (!raw) return null;

    try {
      const state = JSON.parse(raw);
      if (!state || !Array.isArray(state.board)) return null;
      if (state.board.length !== BOARD_SIZE) return null;
      return state;
    } catch (e) {
      return null;
    }
  }

  function loadLeaders() {
    const raw = localStorage.getItem(STORAGE_LEADERS_KEY);
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveLeaders(list) {
    localStorage.setItem(STORAGE_LEADERS_KEY, JSON.stringify(list));
  }

  // Построение интерфейса

  function buildLayout() {
    // Header
    const header = document.createElement("header");

    const title = document.createElement("h1");
    title.textContent = "2048";

    const scoreBox = document.createElement("div");
    scoreBox.className = "score-box";

    const scoreLabel = document.createElement("div");
    scoreLabel.className = "score-label";
    scoreLabel.textContent = "Счёт";

    scoreValueEl = document.createElement("div");
    scoreValueEl.className = "score-value";
    scoreValueEl.textContent = "0";

    scoreBox.append(scoreLabel, scoreValueEl);
    header.append(title, scoreBox);

    root.appendChild(header);

    // Основной контейнер
    const mainLayout = document.createElement("div");
    mainLayout.className = "main-layout";
    root.appendChild(mainLayout);

    // Обёртка игры
    const gameWrapper = document.createElement("div");
    gameWrapper.className = "game-wrapper";
    mainLayout.appendChild(gameWrapper);

    // Сетка
    gridEl = document.createElement("div");
    gridEl.className = "grid";
    gameWrapper.appendChild(gridEl);

    // Генерируем клетки 4x4
    for (let r = 0; r < BOARD_SIZE; r++) {
      const rowCells = [];
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        const span = document.createElement("span");
        cell.appendChild(span);
        gridEl.appendChild(cell);
        rowCells.push(cell);
      }
      cells.push(rowCells);
    }

    // Оверлей окончания игры
    gameOverOverlay = document.createElement("div");
    gameOverOverlay.className = "game-over-overlay hidden";

    const overlayTitle = document.createElement("h2");
    overlayTitle.textContent = "Игра окончена";

    overlayMessage = document.createElement("p");
    overlayMessage.textContent = "Вы можете сохранить рекорд.";

    nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.placeholder = "Введите имя";

    saveInfoText = document.createElement("p");
    saveInfoText.textContent = "";
    saveInfoText.style.fontSize = "13px";

    const overlayButtons = document.createElement("div");
    overlayButtons.className = "overlay-buttons";

    saveResultButton = document.createElement("button");
    saveResultButton.className = "button";
    saveResultButton.textContent = "Сохранить рекорд";

    const restartButton = document.createElement("button");
    restartButton.className = "button";
    restartButton.textContent = "Начать заново";

    overlayButtons.append(saveResultButton, restartButton);

    gameOverOverlay.append(
      overlayTitle,
      overlayMessage,
      nameInput,
      saveInfoText,
      overlayButtons
    );

    gameWrapper.appendChild(gameOverOverlay);

    // Панель кнопок под полем
    const controlsRow = document.createElement("div");
    controlsRow.className = "controls-row";

    const newGameButton = document.createElement("button");
    newGameButton.className = "button";
    newGameButton.textContent = "Новая игра";

    undoButton = document.createElement("button");
    undoButton.className = "button";
    undoButton.textContent = "Отмена хода";
    undoButton.disabled = true;

    const leadersButton = document.createElement("button");
    leadersButton.className = "button";
    leadersButton.textContent = "Лидеры";

    controlsRow.append(newGameButton, undoButton, leadersButton);
    mainLayout.appendChild(controlsRow);

    // Мобильные кнопки управления
    mobileControlsEl = document.createElement("div");
    mobileControlsEl.className = "mobile-controls";

    const btnUp = document.createElement("button");
    btnUp.textContent = "↑";

    const btnLeft = document.createElement("button");
    btnLeft.textContent = "←";

    const btnDown = document.createElement("button");
    btnDown.textContent = "↓";

    const btnRight = document.createElement("button");
    btnRight.textContent = "→";

    mobileControlsEl.append(btnUp, btnLeft, btnDown, btnRight);
    mainLayout.appendChild(mobileControlsEl);

    // Секция таблицы лидеров
    leaderboardSection = document.createElement("section");
    leaderboardSection.className = "leaderboard hidden";

    const lbTitle = document.createElement("h2");
    lbTitle.textContent = "Таблица лидеров";

    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");

    const thName = document.createElement("th");
    thName.textContent = "Имя";

    const thScore = document.createElement("th");
    thScore.textContent = "Очки";

    const thDate = document.createElement("th");
    thDate.textContent = "Дата";

    headRow.append(thName, thScore, thDate);
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    leaderboardTableBody = tbody;
    table.appendChild(tbody);

    const lbCloseButton = document.createElement("button");
    lbCloseButton.className = "button";
    lbCloseButton.textContent = "Вернуться к игре";
    lbCloseButton.style.marginTop = "8px";

    leaderboardSection.append(lbTitle, table, lbCloseButton);
    mainLayout.appendChild(leaderboardSection);

    // События

    newGameButton.addEventListener("click", () => {
      startNewGame();
    });

    undoButton.addEventListener("click", () => {
      undoMove();
    });

    leadersButton.addEventListener("click", () => {
      openLeaderboard();
    });

    lbCloseButton.addEventListener("click", () => {
      closeLeaderboard();
    });

    saveResultButton.addEventListener("click", () => {
      saveCurrentScoreAsRecord();
    });

    restartButton.addEventListener("click", () => {
      hideGameOverOverlay();
      startNewGame();
    });

    // Мобильные кнопки
    btnUp.addEventListener("click", () => handleMove("up"));
    btnDown.addEventListener("click", () => handleMove("down"));
    btnLeft.addEventListener("click", () => handleMove("left"));
    btnRight.addEventListener("click", () => handleMove("right"));

    // Клавиатура
    document.addEventListener("keydown", (e) => {
      if (!isGameActive || isGameOver || isAnimating) {
        return;
      }

      let direction = null;
      if (e.key === "ArrowUp") direction = "up";
      if (e.key === "ArrowDown") direction = "down";
      if (e.key === "ArrowLeft") direction = "left";
      if (e.key === "ArrowRight") direction = "right";

      if (direction) {
        e.preventDefault();
        handleMove(direction);
      }
    });

    // Управление мышью (drag по полю)
    gridEl.addEventListener("mousedown", (e) => {
      if (!isGameActive || isGameOver || isAnimating) return;
      mouseDragStart = { x: e.clientX, y: e.clientY };
    });

    document.addEventListener("mouseup", (e) => {
      if (!mouseDragStart) return;

      const dx = e.clientX - mouseDragStart.x;
      const dy = e.clientY - mouseDragStart.y;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      const minDist = 20;

      let direction = null;
      if (absX > absY && absX > minDist) {
        direction = dx > 0 ? "right" : "left";
      } else if (absY >= absX && absY > minDist) {
        direction = dy > 0 ? "down" : "up";
      }

      if (direction) {
        handleMove(direction);
      }

      mouseDragStart = null;
    });

    window.addEventListener("blur", () => {
      mouseDragStart = null;
    });
  }

  // Отрисовка

  function updateScoreUI() {
    scoreValueEl.textContent = String(score);
  }

  function updateBoardUI() {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const val = board[r][c];
        const cell = cells[r][c];
        const span = cell.firstChild;

        cell.className = "cell";

        if (val !== 0) {
          cell.classList.add("cell-" + val);
          span.textContent = String(val);
        } else {
          span.textContent = "";
        }
      }
    }
  }

  function updateUndoButtonState() {
    undoButton.disabled = !previousState || isGameOver;
  }

  function updateMobileControlsVisibility() {
    if (isGameActive && !isGameOver) {
      mobileControlsEl.classList.remove("hidden");
    } else {
      mobileControlsEl.classList.add("hidden");
    }
  }

  function showGameOverOverlay() {
    isGameActive = false;
    gameOverOverlay.classList.remove("hidden");
    overlayMessage.textContent = "Игра окончена! Введите имя и сохраните рекорд.";
    nameInput.value = "";
    nameInput.classList.remove("hidden");
    saveResultButton.classList.remove("hidden");
    saveInfoText.textContent = "";
    updateMobileControlsVisibility();
  }

  function hideGameOverOverlay() {
    gameOverOverlay.classList.add("hidden");
    isGameActive = true;
    updateMobileControlsVisibility();
  }

  function renderAll() {
    updateScoreUI();
    updateBoardUI();
    updateUndoButtonState();
    updateMobileControlsVisibility();
  }

  // Анимация движения отдельных плиток

  function animateMove(moves, onDone) {
    // Оставляем только реально двигающиеся тайлы
    const realMoves = moves.filter(move => {
      return move.fromRow !== move.toRow || move.fromCol !== move.toCol;
    });

    if (realMoves.length === 0) {
      renderAll();
      if (onDone) onDone();
      return;
    }

    const gridRect = gridEl.getBoundingClientRect();
    const ghosts = [];

    realMoves.forEach(move => {
      const fromCell = cells[move.fromRow][move.fromCol];
      const toCell = cells[move.toRow][move.toCol];

      const fromRect = fromCell.getBoundingClientRect();
      const toRect = toCell.getBoundingClientRect();

      const dx = toRect.left - fromRect.left;
      const dy = toRect.top - fromRect.top;

      const ghost = document.createElement("div");
      ghost.className = "cell";
      if (move.value) {
        ghost.classList.add("cell-" + move.value);
      }

      const span = document.createElement("span");
      span.textContent = String(move.value);
      ghost.appendChild(span);

      ghost.style.position = "absolute";
      ghost.style.left = String(fromRect.left - gridRect.left) + "px";
      ghost.style.top = String(fromRect.top - gridRect.top) + "px";
      ghost.style.width = String(fromRect.width) + "px";
      ghost.style.height = String(fromRect.height) + "px";
      ghost.style.padding = "0";
      ghost.style.transform = "translate(0, 0)";
      ghost.style.transition = "transform 0.15s ease-in-out";

      gridEl.appendChild(ghost);

      ghosts.push({
        element: ghost,
        dx,
        dy
      });
    });

    // Запускаем анимацию на следующем кадре
    requestAnimationFrame(() => {
      isAnimating = true;
      ghosts.forEach(item => {
        item.element.style.transform = "translate(" + item.dx + "px," + item.dy + "px)";
      });

      setTimeout(() => {
        // Удаляем призраки и обновляем реальное поле
        ghosts.forEach(item => {
          if (item.element.parentNode === gridEl) {
            gridEl.removeChild(item.element);
          }
        });

        renderAll();
        isAnimating = false;
        if (onDone) onDone();
      }, 170);
    });
  }

  // Логика ходов

  function handleMove(direction) {
    if (isGameOver || !isGameActive || isAnimating) return;

    const beforeMoveBoard = copyBoard(board);
    const beforeScore = score;

    const result = moveBoard(board, direction);
    const movedBoard = result.board;
    const gained = result.gained;
    const moved = result.moved;
    const moves = result.moves;

    if (!moved) {
      return;
    }

    previousState = {
      board: beforeMoveBoard,
      score: beforeScore
    };

    board = movedBoard;
    score += gained;

    const tilesCount = Math.random() < 0.5 ? 1 : 2;
    addRandomTiles(tilesCount);

    const noMoreMoves = !hasMoves(board);
    if (noMoreMoves) {
      isGameOver = true;
    }

    updateScoreUI();
    updateUndoButtonState();
    updateMobileControlsVisibility();

    animateMove(moves, () => {
      if (isGameOver) {
        showGameOverOverlay();
      }
      saveGameState();
    });
  }

  function undoMove() {
    if (!previousState || isGameOver || isAnimating) return;
    board = copyBoard(previousState.board);
    score = previousState.score;
    previousState = null;
    renderAll();
    saveGameState();
  }

  function startNewGame() {
    board = createEmptyBoard();
    score = 0;
    isGameOver = false;
    previousState = null;
    isGameActive = true;

    const startTiles = 1 + Math.floor(Math.random() * 3);
    addRandomTiles(startTiles);

    hideGameOverOverlay();
    renderAll();
    saveGameState();
  }

  // Таблица лидеров

  function saveCurrentScoreAsRecord() {
    const name = nameInput.value.trim();
    if (!name) {
      alert("Введите имя, чтобы сохранить рекорд");
      return;
    }

    const leaders = loadLeaders();
    const now = new Date();

    leaders.push({
      name,
      score,
      date: now.toISOString()
    });

    leaders.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return new Date(a.date) - new Date(b.date);
    });

    const top10 = leaders.slice(0, 10);
    saveLeaders(top10);

    nameInput.classList.add("hidden");
    saveResultButton.classList.add("hidden");
    overlayMessage.textContent = "Ваш рекорд сохранён.";
    saveInfoText.textContent = "Вы можете начать новую игру или посмотреть таблицу лидеров.";

    renderLeaderboard();
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "";
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}.${month}.${year}`;
  }

  function renderLeaderboard() {
    const leaders = loadLeaders();

    while (leaderboardTableBody.firstChild) {
      leaderboardTableBody.removeChild(leaderboardTableBody.firstChild);
    }

    leaders.forEach(record => {
      const tr = document.createElement("tr");

      const tdName = document.createElement("td");
      tdName.textContent = record.name;

      const tdScore = document.createElement("td");
      tdScore.textContent = String(record.score);

      const tdDate = document.createElement("td");
      tdDate.textContent = formatDate(record.date);

      tr.append(tdName, tdScore, tdDate);
      leaderboardTableBody.appendChild(tr);
    });
  }

  function openLeaderboard() {
    isGameActive = false;
    leaderboardSection.classList.remove("hidden");
    updateMobileControlsVisibility();
    renderLeaderboard();
  }

  function closeLeaderboard() {
    leaderboardSection.classList.add("hidden");
    if (!isGameOver) {
      isGameActive = true;
    }
    updateMobileControlsVisibility();
  }

  // Инициализация

  buildLayout();

  const saved = loadGameState();
  if (saved) {
    board = saved.board;
    score = saved.score || 0;
    isGameOver = !!saved.isGameOver;

    if (isGameOver) {
      showGameOverOverlay();
    } else {
      isGameActive = true;
    }
    renderAll();
  } else {
    startNewGame();
  }
});

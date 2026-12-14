const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
];
const board = Array(9).fill("");
const cells = [...document.querySelectorAll(".cell")];
const status = document.querySelector("#game-status");
const undo = document.querySelector("#undo");
const difficultyField = document.querySelector("#difficulty-field");
const difficultySelect = document.querySelector("#difficulty");
const scoreFields = {
    X: document.querySelector("#score-x"),
    O: document.querySelector("#score-o"),
    draw: document.querySelector("#score-draw")
};
const storageKey = "tic-tac-toe-settings";
const difficulties = ["easy", "medium", "hard"];

function readSettings() {
    let saved;
    try {
        saved = JSON.parse(localStorage.getItem(storageKey));
    } catch {
        // A new session can start without saved settings.
    }
    const cleanScore = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
    const scores = Object.fromEntries(["local", "computer"].map(mode => [
        mode,
        Object.fromEntries(Object.keys(scoreFields).map(key => [key, cleanScore(saved?.scores?.[mode]?.[key])]))
    ]));
    return {
        mode: saved?.mode === "computer" ? "computer" : "local",
        difficulty: difficulties.includes(saved?.difficulty) ? saved.difficulty : "medium",
        scores
    };
}

const settings = readSettings();
let moves = [];
let turn = "X";
let result = null;
let activeCell = 0;
let computerTimer;

function saveSettings() {
    try {
        localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {
        // Scores and settings still work in memory.
    }
}

function outcome(position) {
    const line = lines.find(([a, b, c]) => position[a] && position[a] === position[b] && position[a] === position[c]);
    if (line) return { winner: position[line[0]], line };
    return position.every(Boolean) ? { winner: "draw", line: [] } : null;
}

function openCells(position) {
    return position.flatMap((mark, index) => mark ? [] : [index]);
}

function minimax(position, mark, depth) {
    const end = outcome(position);
    if (end) {
        if (end.winner === "draw") return 0;
        return end.winner === "O" ? 10 - depth : depth - 10;
    }

    const values = openCells(position).map(index => {
        position[index] = mark;
        const score = minimax(position, mark === "O" ? "X" : "O", depth + 1);
        position[index] = "";
        return score;
    });
    return mark === "O" ? Math.max(...values) : Math.min(...values);
}

function computerMove() {
    const choices = openCells(board);
    const randomMove = () => choices[Math.floor(Math.random() * choices.length)];
    if (settings.difficulty === "easy") return randomMove();

    const position = [...board];
    if (settings.difficulty === "medium") {
        for (const mark of ["O", "X"]) {
            const tactical = choices.find(index => {
                position[index] = mark;
                const wins = outcome(position)?.winner === mark;
                position[index] = "";
                return wins;
            });
            if (tactical !== undefined) return tactical;
        }
        return choices.includes(4) ? 4 : randomMove();
    }

    let bestMove = choices[0];
    let bestScore = -Infinity;
    for (const index of choices) {
        position[index] = "O";
        const score = minimax(position, "X", 1);
        position[index] = "";
        if (score > bestScore) {
            bestScore = score;
            bestMove = index;
        }
    }
    return bestMove;
}

function computerTurn() {
    return settings.mode === "computer" && turn === "O" && !result;
}

function render() {
    const solo = settings.mode === "computer";
    difficultyField.hidden = !solo;
    document.querySelector("#label-x").textContent = solo ? "You (X)" : "Player X";
    document.querySelector("#label-o").textContent = solo ? "CPU (O)" : "Player O";

    for (const [key, field] of Object.entries(scoreFields)) {
        field.textContent = String(settings.scores[settings.mode][key]);
    }

    let message = `Player ${turn}’s turn`;
    if (solo) message = computerTurn() ? "Computer is thinking…" : "Your turn (X)";
    if (result?.winner === "draw") message = "It’s a draw";
    else if (result) message = solo
        ? (result.winner === "X" ? "You win!" : "Computer wins")
        : `Player ${result.winner} wins!`;
    if (status.textContent !== message) status.textContent = message;

    for (const [index, cell] of cells.entries()) {
        const mark = board[index];
        cell.dataset.mark = mark;
        cell.classList.toggle("win", result?.line.includes(index) ?? false);
        cell.setAttribute("aria-label", `Row ${Math.floor(index / 3) + 1}, column ${index % 3 + 1}, ${mark || "empty"}`);
        cell.setAttribute("aria-disabled", String(Boolean(mark || result || computerTurn())));
        cell.tabIndex = index === activeCell ? 0 : -1;
    }
    undo.disabled = moves.length === 0 || Boolean(result);
}

function play(index) {
    board[index] = turn;
    moves.push(index);
    result = outcome(board);
    if (result) {
        settings.scores[settings.mode][result.winner]++;
        saveSettings();
    } else {
        turn = turn === "X" ? "O" : "X";
    }
    render();
    if (computerTurn()) computerTimer = setTimeout(() => play(computerMove()), 260);
}

function startRound(focusBoard = false) {
    clearTimeout(computerTimer);
    board.fill("");
    moves = [];
    turn = "X";
    result = null;
    activeCell = 0;
    render();
    if (focusBoard) cells[activeCell].focus();
}

function moveFocus(index) {
    cells[activeCell].tabIndex = -1;
    activeCell = index;
    cells[index].tabIndex = 0;
    cells[index].focus();
}

for (const [index, cell] of cells.entries()) {
    cell.addEventListener("click", () => {
        moveFocus(index);
        if (!board[index] && !result && !computerTurn()) play(index);
    });
    cell.addEventListener("keydown", event => {
        const row = Math.floor(index / 3);
        const col = index % 3;
        const next = {
            ArrowLeft: row * 3 + (col + 2) % 3,
            ArrowRight: row * 3 + (col + 1) % 3,
            ArrowUp: ((row + 2) % 3) * 3 + col,
            ArrowDown: ((row + 1) % 3) * 3 + col,
            Home: 0,
            End: 8
        }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        moveFocus(next);
    });
}

undo.addEventListener("click", () => {
    clearTimeout(computerTimer);
    // In solo mode, undo through the last human move even if the computer has already replied.
    if (settings.mode === "computer" && turn === "X") board[moves.pop()] = "";
    const index = moves.pop();
    board[index] = "";
    turn = moves.length % 2 === 0 ? "X" : "O";
    render();
    moveFocus(index);
});

document.querySelector("#new-round").addEventListener("click", () => startRound(true));
document.querySelector("#reset-scores").addEventListener("click", () => {
    for (const key of Object.keys(scoreFields)) settings.scores[settings.mode][key] = 0;
    saveSettings();
    render();
    status.textContent = `Scores cleared. ${status.textContent}`;
});

for (const option of document.querySelectorAll('[name="mode"]')) {
    option.checked = option.value === settings.mode;
    option.addEventListener("change", () => {
        settings.mode = option.value;
        saveSettings();
        startRound();
    });
}

difficultySelect.value = settings.difficulty;
difficultySelect.addEventListener("change", () => {
    settings.difficulty = difficultySelect.value;
    saveSettings();
    startRound();
});

startRound();

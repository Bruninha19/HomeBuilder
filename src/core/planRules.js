import { GAME_CONFIG, TILE_TYPES, ROOM_TYPES, ROOM_RULES, REQUIREMENTS, BALANCE } from '../config/gameConfig.js';

const { width, height } = GAME_CONFIG;
const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BOUNDARIES = ['wall', 'door', 'window'];

export function createEmptyGrid() {
    return Array.from({ length: height }, () => Array(width).fill(null));
}

export function sanitizeGrid(source) {
    const grid = createEmptyGrid();

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const cell = source?.[y]?.[x];

            if (cell && Object.hasOwn(TILE_TYPES, cell.type)) {
                grid[y][x] = { type: cell.type, rotation: Number(cell.rotation) || 0 };
            }
        }
    }

    return grid;
}

// func pra definir grupo de pisos vizinhos do mesmo tipo
export function findRooms(grid) {
    const visited = new Set();
    const rooms = [];

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const type = grid[y][x]?.type;

            if (!ROOM_TYPES.includes(type) || visited.has(`${x},${y}`)) continue;

            const tiles = [];
            const pending = [[x, y]];
            visited.add(`${x},${y}`);
            let closed = true;
            let hasDoor = false;

            while (pending.length) {
                const [cx, cy] = pending.pop();
                tiles.push([cx, cy]);

                for (const [dx, dy] of NEIGHBORS) {
                    const nx = cx + dx;
                    const ny = cy + dy;

                    const next = grid[ny]?.[nx]?.type;

                    if (next === type) {
                        if (!visited.has(`${nx},${ny}`)) {
                            visited.add(`${nx},${ny}`);
                            pending.push([nx, ny]);
                        }
                    } else if (!BOUNDARIES.includes(next)) {
                        closed = false;
                    }

                    if (next === 'door') hasDoor = true;
                }
            }

            rooms.push({ id: `${type}-${x}-${y}`, type, tiles, closed, hasDoor });
        }
    }

    return rooms;
}

// O que falta para o cliente aceitar o cômodo
export function roomProblems(room) {
    const problems = [];
    const { min } = ROOM_RULES[room.type];

    if (room.tiles.length < min) problems.push(`menor que ${min} quadrados`);

    if (BALANCE.requireWalls) {
        if (!room.closed) problems.push('sem fechar com paredes');
        if (!room.hasDoor) problems.push('sem porta');
    }

    return problems;
}

export function validateRequirements(grid, requirements) {
    const rooms = findRooms(grid);

    return Object.entries(REQUIREMENTS).map(([key, label]) => {
        const sameType = rooms.filter(room => room.type === key);

        const actual = key === 'window'
            ? grid.flat().filter(cell => cell?.type === key).length
            : sameType.filter(room => !roomProblems(room).length).length;

        const required = requirements[key] || 0;
        const problems = [...new Set(sameType.flatMap(roomProblems))];

        return { key, label, actual, required, valid: actual >= required, problems };
    });
}

export function buildFloorPlan(grid) {
    const layers = { floor: [], walls: [], objects: [], areas: [] };

    grid.forEach((row, y) => row.forEach((cell, x) => {
        if (!cell) return;

        const item = { x, y, type: cell.type, rotation: cell.rotation };

        if (cell.type === 'floor') layers.floor.push(item);
        else if (cell.type === 'wall') layers.walls.push(item);
        else if (cell.type === 'door' || cell.type === 'window') layers.objects.push(item);
        else layers.areas.push(item);
    }));

    return {
        width,
        height,
        tileSize: GAME_CONFIG.tileSize,
        grid: sanitizeGrid(grid),
        layers,
        rooms: findRooms(grid),
        completedAt: new Date().toISOString()
    };
}
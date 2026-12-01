import { GAME_CONFIG, TILE_TYPES, ROOM_TYPES, REQUIREMENTS } from '../config/gameConfig.js';

const { width, height } = GAME_CONFIG;
const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AREA_TYPES = new Set(['floor', 'wall', 'garden', ...ROOM_TYPES]);
const MAX_ROOM_COUNTS = { kitchen: 1, garage: 1 };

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

            while (pending.length) {
                const [cx, cy] = pending.pop();
                tiles.push([cx, cy]);

                for (const [dx, dy] of NEIGHBORS) {
                    const nx = cx + dx;
                    const ny = cy + dy;

                    if (grid[ny]?.[nx]?.type === type && !visited.has(`${nx},${ny}`)) {
                        visited.add(`${nx},${ny}`);
                        pending.push([nx, ny]);
                    }
                }
            }

            rooms.push({ id: `${type}-${x}-${y}`, type, tiles });
        }
    }

    return rooms;
}

export function validateRequirements(grid, requirements) {
    const rooms = findRooms(grid);

    return Object.entries(REQUIREMENTS).map(([key, label]) => {
        const actual = key === 'window'
            ? grid.flat().filter(cell => cell?.type === key).length
            : key === 'area'
                ? grid.flat().filter(cell => AREA_TYPES.has(cell?.type)).length
                : rooms.filter(room => room.type === key).length;

        const required = Number(requirements[key]) || 0;
        const roomCountWithinLimit = !Object.hasOwn(MAX_ROOM_COUNTS, key)
            || actual <= MAX_ROOM_COUNTS[key];
        const areaWithinLimit = key !== 'area' || required === 0
            || actual <= Math.min(GAME_CONFIG.maxArea, Math.ceil(required * 1.25));

        return {
            key,
            label,
            actual,
            required,
            valid: actual >= required && areaWithinLimit && roomCountWithinLimit
        };
    });
}

export function buildFloorPlan(grid, floors = 1) {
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
        floors,
        grid: sanitizeGrid(grid),
        layers,
        rooms: findRooms(grid),
        completedAt: new Date().toISOString()
    };
}

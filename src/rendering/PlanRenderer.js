import { Container, Graphics, Text } from 'pixi.js';
import { GAME_CONFIG, TILE_TYPES } from '../config/gameConfig.js';

const { tileSize } = GAME_CONFIG;

export class PlanRenderer {
    constructor() {
        this.container = new Container();
        this.tiles = new Graphics();
        this.symbols = new Container();
        this.labels = new Map();

        this.container.addChild(this.tiles, this.symbols);
    }

    draw(grid, built = null) {
        this.tiles.clear();
        this.labels.forEach(label => { label.visible = false; });

        grid.forEach((row, y) => row.forEach((cell, x) => {
            if (!cell) return;

            const index = y * GAME_CONFIG.width + x;
            const type = TILE_TYPES[cell.type];
            const ready = !built || built.has(index);

            this.tiles
                .rect(x * tileSize + 1, y * tileSize + 1, tileSize - 2, tileSize - 2)
                .fill({ color: type.color, alpha: ready ? 1 : 0.25 });

            if (!ready) {
                this.tiles
                    .rect(x * tileSize + 3, y * tileSize + 3, tileSize - 6, tileSize - 6)
                    .stroke({ color: type.color, width: 1 });
            }

            if (type.symbol) this.drawSymbol(index, x, y, cell, type, ready);
        }));
    }

    drawSymbol(index, x, y, cell, type, ready) {
        let label = this.labels.get(index);

        if (!label) {
            label = new Text({
                text: type.symbol,
                style: { fontFamily: 'monospace', fontSize: 14, fill: 0xffffff }
            });

            label.anchor.set(0.5);
            label.position.set((x + 0.5) * tileSize, (y + 0.5) * tileSize);

            this.labels.set(index, label);
            this.symbols.addChild(label);
        }

        label.text = type.symbol;
        label.rotation = cell.rotation * Math.PI / 180;
        label.tint = ready ? 0x17202c : 0xffffff;
        label.alpha = ready ? 1 : 0.7;
        label.visible = true;
    }
}
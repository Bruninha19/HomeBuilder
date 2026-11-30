import { Container, Graphics } from 'pixi.js';
import { GAME_CONFIG } from '../config/gameConfig.js';

export class GridRenderer {
    constructor() {
        this.container = new Container();
        this.graphics = new Graphics();

        this.container.addChild(this.graphics);

        this.draw();
    }

    draw() {
        const {
            width,
            height,
            tileSize
        } = GAME_CONFIG;

        const graphics = this.graphics;

        graphics.clear();

        graphics
            .rect(
                0,
                0,
                width * tileSize,
                height * tileSize
            )
            .fill(0x182230);

        for (let x = 0; x <= width; x++) {
            const position = x * tileSize;

            graphics
                .moveTo(position, 0)
                .lineTo(position, height * tileSize)
                .stroke({
                    color: 0x344255,
                    width: 1
                });
        }

        for (let y = 0; y <= height; y++) {
            const position = y * tileSize;

            graphics
                .moveTo(0, position)
                .lineTo(width * tileSize, position)
                .stroke({
                    color: 0x344255,
                    width: 1
                });
        }
    }
}
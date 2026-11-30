import { Container, Graphics } from 'pixi.js';
import { GAME_CONFIG } from '../config/gameConfig.js';

const { tileSize } = GAME_CONFIG;
const center = value => (value + 0.5) * tileSize;

// Personagem (tem que trocar por um Sprite quando tiver a foto)
export class WorkerSprite {
    constructor() {
        this.container = new Container();
        this.body = new Graphics();
        this.arrow = new Graphics();
        this.target = { x: 0, y: 0 };

        this.body
            .rect(-6, 0, 12, 9).fill(0xe8752a)  
            .rect(-5, -6, 10, 7).fill(0xf0c29a) 
            .rect(-7, -10, 14, 5).fill(0xffd23f)
            .rect(-3, -4, 2, 2).fill(0x222222)
            .rect(2, -4, 2, 2).fill(0x222222);

        this.arrow.poly([14, 0, 9, -4, 9, 4]).fill(0xffff88);

        this.container.addChild(this.body, this.arrow);
    }

    place(x, y) {
        this.target = { x: center(x), y: center(y) };
        this.container.position.set(this.target.x, this.target.y);
    }

    moveTo(x, y) {
        this.target = { x: center(x), y: center(y) };
    }

    face(dx, dy) {
        this.arrow.rotation = Math.atan2(dy, dx);
    }

    update(deltaMS) {
        const amount = Math.min(1, deltaMS / 60);
        const { position } = this.container;

        position.x += (this.target.x - position.x) * amount;
        position.y += (this.target.y - position.y) * amount;
    }
}
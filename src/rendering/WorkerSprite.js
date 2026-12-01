import { Assets, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { GAME_CONFIG } from '../config/gameConfig.js';

const { tileSize } = GAME_CONFIG;
const center = value => (value + 0.5) * tileSize;

const SPRITE_PATH = '/assets/sprites/builder.png';
const TARGET_HEIGHT = tileSize * 1.15;

const FRAMES = {
    front: { x: 91, y: 882, w: 75, h: 124 },
    side: { x: 281, y: 882, w: 76, h: 124 },
    back: { x: 678, y: 882, w: 74, h: 124 },
    walk: [
        { x: 76, y: 232, w: 97, h: 151 },
        { x: 272, y: 232, w: 89, h: 151 },
        { x: 464, y: 232, w: 88, h: 151 },
        { x: 650, y: 232, w: 93, h: 151 },
        { x: 844, y: 232, w: 89, h: 151 },
        { x: 1039, y: 232, w: 90, h: 151 },
        { x: 1225, y: 232, w: 92, h: 151 },
    ],
    work: [
        { x: 96, y: 728, w: 102, h: 138 },
        { x: 283, y: 728, w: 100, h: 138 },
        { x: 470, y: 728, w: 107, h: 138 },
        { x: 653, y: 728, w: 116, h: 138 },
        { x: 844, y: 728, w: 112, h: 138 },
        { x: 1039, y: 728, w: 127, h: 138 },
        { x: 1236, y: 728, w: 115, h: 138 },
    ],
};

let spriteSheetPromise = null;

function loadBuilderTextures() {
    if (!spriteSheetPromise) {
        spriteSheetPromise = Assets.load(SPRITE_PATH).then((baseTexture) => {
            const source = baseTexture.source;
            const makeTex = (f) => new Texture({
                source,
                frame: new Rectangle(f.x, f.y, f.w, f.h),
            });

            return {
                front: makeTex(FRAMES.front),
                side: makeTex(FRAMES.side),
                back: makeTex(FRAMES.back),
                walk: FRAMES.walk.map(makeTex),
                work: FRAMES.work.map(makeTex),
            };
        });
    }
    return spriteSheetPromise;
}

export class WorkerSprite {
    constructor(shirtColor = 0xe8752a) {
        this.container = new Container();
        this.body = new Graphics();
        this.sprite = null;
        this.textures = null;
        this.arrow = new Graphics();
        this.progress = new Graphics();
        this.target = { x: 0, y: 0 };
        this.facing = { dx: 0, dy: 1 };
        this.animTime = 0;
        this.isWorking = false;

        this.body
            .rect(-6, 0, 12, 9).fill(shirtColor)
            .rect(-5, -6, 10, 7).fill(0xf0c29a)
            .rect(-7, -10, 14, 5).fill(0xffd23f)
            .rect(-3, -4, 2, 2).fill(0x222222)
            .rect(2, -4, 2, 2).fill(0x222222);

        this.arrow.poly([14, 0, 9, -4, 9, 4]).fill(0xffff88);

        this.progress.visible = false;
        this.container.addChild(this.body, this.arrow, this.progress);

        loadBuilderTextures().then((textures) => {
            this.textures = textures;
            this.sprite = new Sprite(textures.front);
            this.sprite.anchor.set(0.5, 0.58);
            const scale = TARGET_HEIGHT / textures.front.height;
            this.sprite.scale.set(scale);
            if (shirtColor !== 0xe8752a) {
                this.sprite.tint = shirtColor;
            }
            this.body.visible = false;
            this.container.addChildAt(this.sprite, 0);
            this._updateSpriteFrame(0);
        }).catch(() => {
            // Mantém o Graphics de fallback caso o sprite não carregue
        });
    }

    place(x, y) {
        this.target = { x: center(x), y: center(y) };
        this.container.position.set(this.target.x, this.target.y);
    }

    moveTo(x, y) {
        this.target = { x: center(x), y: center(y) };
    }

    face(dx, dy) {
        this.facing = { dx, dy };
        this.arrow.rotation = Math.atan2(dy, dx);
    }

    setWorkProgress(ratio) {
        this.progress.clear();
        this.isWorking = ratio !== null;

        if (ratio === null) {
            this.progress.visible = false;
            return;
        }

        const progress = Math.max(0, Math.min(1, ratio));
        this.progress.visible = true;
        this.progress
            .rect(-8, -16, 16, 3)
            .fill(0x101722)
            .rect(-7, -15, 14 * progress, 1)
            .fill(0xffd23f);
    }

    _updateSpriteFrame(deltaMS) {
        if (!this.sprite || !this.textures) return;

        const { position } = this.container;
        const moving = Math.hypot(this.target.x - position.x, this.target.y - position.y) > 0.5;
        const { dx, dy } = this.facing;

        let nextTexture = this.textures.front;
        if (this.isWorking) {
            this.animTime += deltaMS;
            const idx = Math.floor(this.animTime / 90) % this.textures.work.length;
            nextTexture = this.textures.work[idx];
        } else if (moving) {
            this.animTime += deltaMS;
            const idx = Math.floor(this.animTime / 80) % this.textures.walk.length;
            nextTexture = this.textures.walk[idx];
        } else if (dy < 0 && dx === 0) {
            nextTexture = this.textures.back;
        } else if (dx !== 0) {
            nextTexture = this.textures.side;
        }

        if (this.sprite.texture !== nextTexture) {
            this.sprite.texture = nextTexture;
        }

        const baseScale = TARGET_HEIGHT / nextTexture.height;
        const flipX = dx < 0 ? -1 : 1;
        this.sprite.scale.set(baseScale * flipX, baseScale);
    }

    update(deltaMS) {
        const amount = Math.min(1, deltaMS / 60);
        const { position } = this.container;

        position.x += (this.target.x - position.x) * amount;
        position.y += (this.target.y - position.y) * amount;

        this._updateSpriteFrame(deltaMS);
    }
}
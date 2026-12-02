import { Container, Graphics, Sprite, Assets, Text } from 'pixi.js';
import { GAME_CONFIG, TILE_TYPES } from '../config/gameConfig.js';

const { tileSize } = GAME_CONFIG;

// Cache global de texturas (evita recarregar a cada draw)
const textureCache = new Map();
let spritesLoadingPromise = null;

function loadTexture(path) {
    if (!path) return Promise.resolve(null);
    if (textureCache.has(path)) return Promise.resolve(textureCache.get(path));

    return Assets.load(path)
        .then(texture => {
            textureCache.set(path, texture);
            return texture;
        })
        .catch(error => {
            console.warn(`Falha ao carregar sprite: ${path}`, error);
            textureCache.set(path, null);
            return null;
        });
}

function preloadAllSprites() {
    if (spritesLoadingPromise) return spritesLoadingPromise;

    const paths = new Set(
        Object.values(TILE_TYPES)
            .map(type => type.sprite)
            .filter(Boolean)
    );

    spritesLoadingPromise = Promise.all([...paths].map(loadTexture));
    return spritesLoadingPromise;
}

export class PlanRenderer {
    constructor() {
        this.container = new Container();
        this.tiles = new Graphics();
        this.symbols = new Container();
        this.labels = new Map();   // fallback de texto (legado)
        this.sprites = new Map();  // sprites por índice de célula
        this.lastGrid = null;
        this.lastBuilt = null;

        this.container.addChild(this.tiles, this.symbols);

        // Pré-carrega e redesenha quando estiver pronto
        preloadAllSprites().then(() => {
            if (this.lastGrid) this.draw(this.lastGrid, this.lastBuilt);
        });
    }

    draw(grid, built = null) {
        this.lastGrid = grid;
        this.lastBuilt = built;

        this.tiles.clear();

        // Esconde tudo antes de redesenhar
        this.labels.forEach(label => { label.visible = false; });
        this.sprites.forEach(sprite => { sprite.visible = false; });

        grid.forEach((row, y) => row.forEach((cell, x) => {
            if (!cell) return;

            const index = y * GAME_CONFIG.width + x;
            const type = TILE_TYPES[cell.type];
            const ready = !built || built.has(index);

            // Base colorida
            this.tiles
                .rect(x * tileSize + 1, y * tileSize + 1, tileSize - 2, tileSize - 2)
                .fill({ color: type.color, alpha: ready ? 1 : 0.25 });

            if (!ready) {
                this.tiles
                    .rect(x * tileSize + 3, y * tileSize + 3, tileSize - 6, tileSize - 6)
                    .stroke({ color: type.color, width: 1 });
            }

            // Sprite SVG (se houver) ou símbolo de texto (fallback)
            if (type.sprite) {
                this.drawSprite(index, x, y, cell, type, ready);
            } else if (type.symbol) {
                this.drawSymbol(index, x, y, cell, type, ready);
            }
        }));
    }

    drawSprite(index, x, y, cell, type, ready) {
        let sprite = this.sprites.get(index);

        if (!sprite) {
            const texture = textureCache.get(type.sprite);

            // Se ainda não carregou, tenta o fallback de texto temporário
            if (!texture) {
                if (type.symbol) this.drawSymbol(index, x, y, cell, type, ready);
                return;
            }

            sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.position.set((x + 0.5) * tileSize, (y + 0.5) * tileSize);

            // Ajusta o SVG para caber no tile (mantendo proporção)
            const scale = Math.min(
                (tileSize - 4) / texture.width,
                (tileSize - 4) / texture.height
            );
            sprite.scale.set(scale);

            this.sprites.set(index, sprite);
            this.symbols.addChild(sprite);
        }

        sprite.visible = true;
        sprite.rotation = cell.rotation * Math.PI / 180;
        sprite.alpha = ready ? 1 : 0.35;
        sprite.tint = ready ? 0xffffff : 0x888888;
    }

    // Fallback legado — usado quando não há sprite (ou enquanto carrega)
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
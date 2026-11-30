import { Application } from 'pixi.js';
import { GAME_CONFIG } from '../config/gameConfig.js';
import { GridRenderer } from './GridRenderer.js';

export async function createPixiApp(containerId) {
    const container = document.getElementById(containerId);

    if (!container) {
        throw new Error(`Container não encontrado: ${containerId}`);
    }

    const app = new Application();

    await app.init({
        width: GAME_CONFIG.canvasWidth,
        height: GAME_CONFIG.canvasHeight,
        backgroundColor: 0x182230,
        antialias: false,
        resolution: 1,
        autoDensity: true
    });

    container.appendChild(app.canvas);
    container.addEventListener('contextmenu', event => event.preventDefault());

    app.stage.addChild(new GridRenderer().container);

    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;

    return app;
}

export function cellFromEvent(event) {
    const x = Math.floor(event.global.x / GAME_CONFIG.tileSize);
    const y = Math.floor(event.global.y / GAME_CONFIG.tileSize);

    const inside = x >= 0 && y >= 0 && x < GAME_CONFIG.width && y < GAME_CONFIG.height;

    return inside ? { x, y } : null;
}
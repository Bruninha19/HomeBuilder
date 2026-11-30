import './styles/main.css';

import { createPixiApp } from './rendering/createPixiApp.js';
import { ClientScreen } from './screens/ClientScreen.js';
import { ArchitectScreen } from './screens/ArchitectScreen.js';
import { BuilderScreen } from './screens/BuilderScreen.js';
import { ClientReviewScreen } from './screens/ClientReviewScreen.js';
import { Navigation } from './ui/Navigation.js';
import { restore } from './core/gameState.js';

async function initializeGame() {
    try {
        new Navigation();
        new ClientScreen();

        new ArchitectScreen(await createPixiApp('architect-canvas'));
        new BuilderScreen(await createPixiApp('builder-canvas'));
        new ClientReviewScreen(await createPixiApp('client-review-canvas'));

        restore();
        console.log('House Builder inicializado!');
    } catch (error) {
        console.error('Erro ao inicializar o jogo:', error);
    }
}

initializeGame();
// Ponto de entrada: só monta as peças
import './styles/main.css';

import { createPixiApp } from './rendering/createPixiApp.js';
import { ClientScreen } from './screens/ClientScreen.js';
import { ClientReviewScreen } from './screens/ClientReviewScreen.js';
import { ArchitectScreen } from './screens/ArchitectScreen.js';
import { BuilderScreen } from './screens/BuilderScreen.js';
import { Navigation } from './ui/Navigation.js';
import { restore } from './core/gameState.js';

async function initializeGame() {
    try {
        new Navigation();
        new ClientScreen();
        new ClientReviewScreen();

        new ArchitectScreen(await createPixiApp('architect-canvas'));
        new BuilderScreen(await createPixiApp('builder-canvas'));

        restore();
        console.log('House Builder inicializado!');
    } catch (error) {
        console.error('Erro ao inicializar o jogo:', error);
    }
}

function formatarOrcamento(valor) {
    return Number(valor).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

initializeGame();
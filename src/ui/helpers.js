import { loadProject } from '../core/gameState.js';
import { readJSONFile } from '../services/persistence.js';

export const byId = id => document.getElementById(id);

export function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

let toastTimer;

export function notify(message) {
    const toast = byId('toast');

    toast.textContent = message;
    toast.classList.add('show');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

export function bindImport(inputId) {
    byId(inputId).addEventListener('change', async event => {
        const input = event.target;
        const file = input.files[0];

        if (!file) return;

        try {
            loadProject(await readJSONFile(file));
            notify('Projeto importado!');
        } catch (error) {
            alert(`Erro ao importar JSON: ${error.message}`);
        } finally {
            input.value = '';
        }
    });
}
import { GAME_CONFIG, TILE_TYPES } from '../config/gameConfig.js';
import { downloadJSON, readJSONFile } from '../services/persistence.js';
import { prepareClientReview } from '../services/clientReviewService.js';
import { byId, escapeHTML, notify } from '../ui/helpers.js';

export class ClientReviewScreen {
    constructor() {
        byId('client-review-import').addEventListener('change', event => {
            this.importConstruction(event.target);
        });
        byId('approve-construction').addEventListener('click', () => {
            this.selectDecision('approved');
        });
        byId('request-construction-changes').addEventListener('click', () => {
            this.selectDecision('changes-requested');
        });
        byId('export-client-review').addEventListener('click', () => {
            this.exportResponse();
        });
    }

    async importConstruction(input) {
        const file = input.files[0];
        if (!file) return;

        try {
            this.review = prepareClientReview(await readJSONFile(file));
            this.render();
            notify('Obra carregada para validação.');
        } catch (error) {
            this.review = null;
            byId('client-review-content').classList.add('hidden');
            byId('client-review-info').textContent = error.message;
            alert(`Erro ao importar obra: ${error.message}`);
        } finally {
            input.value = '';
        }
    }

    render() {
        const { project, construction, results } = this.review;
        const summary = byId('client-review-results');
        const resultRows = results.requirements.map(result => `
            <div class="requirement">
                <span>${escapeHTML(result.label)}${result.key === 'area' ? ' (máx. 25% acima)' : ''}</span>
                <span class="${result.valid ? 'good' : 'bad'}">
                    ${result.actual}/${result.required} ${result.valid ? '✓' : '✗'}
                </span>
            </div>
        `);

        resultRows.push(this.resultRow('Andares', project.client.floors, results.floorsMatch));
        resultRows.push(this.resultRow(
            'Construção completa',
            `${results.completedTiles}/${results.totalTiles}`,
            results.completed
        ));
        resultRows.push(this.resultRow(
            'Orçamento restante',
            `$${construction.money}/$${project.client.budget}`,
            results.withinBudget
        ));
        resultRows.push(this.resultRow(
            'Prazo',
            `${results.days}/${results.effectiveDeadline} dias`,
            results.withinDeadline
        ));
        resultRows.push(`
            <div class="requirement">
                <span>Elementos acelerados</span>
                <span>${construction.acceleratedTiles}</span>
            </div>
        `);

        summary.innerHTML = resultRows.join('');
        byId('client-review-info').textContent = 'Obra importada. Confira os resultados e registre sua decisão.';
        byId('client-review-project-name').textContent = project.project.name;
        byId('client-review-status').textContent = results.approved
            ? 'Todos os critérios foram atendidos. A obra pode ser aprovada.'
            : 'Há critérios pendentes. Solicite ajustes para continuar.';
        byId('client-review-learning-feedback').textContent = results.approved
            ? 'MR-MPS-SW: a verificação comparou o resultado com critérios definidos. Registre a aprovação para concluir este ciclo.'
            : `MR-MPS-SW e REQ: a validação encontrou pendências (${this.pendingChecks().join(', ')}). Registre o feedback para orientar a correção e uma nova verificação.`;
        byId('client-review-notes').value = this.review.previousReview?.notes || '';
        byId('approve-construction').disabled = !results.approved;
        byId('request-construction-changes').disabled = false;
        byId('export-client-review').classList.add('hidden');
        byId('client-review-content').classList.remove('hidden');

        const actualArea = results.requirements.find(result => result.key === 'area')?.actual ?? 0;
        byId('client-review-brief').textContent = [
            `Projeto: ${project.project.name}`,
            `Estilo: ${project.client.style}`,
            `Área medida na planta: ${actualArea} m²`,
            `Área desejada: ${project.client.requirements.area} m²`,
            `Andares: ${project.client.floors}`,
            `Observações: ${project.client.notes || 'Nenhuma.'}`
        ].join('\n');

        this.drawPlan();
    }

    pendingChecks() {
        const { results } = this.review;
        const pending = results.requirements
            .filter(result => !result.valid)
            .map(result => result.label);

        if (!results.floorsMatch) pending.push('número de andares');
        if (!results.completed) pending.push('obra incompleta');
        if (!results.withinBudget) pending.push('orçamento');
        if (!results.withinDeadline) pending.push('prazo');
        return pending;
    }

    resultRow(label, value, valid) {
        return `
            <div class="requirement">
                <span>${escapeHTML(label)}</span>
                <span class="${valid ? 'good' : 'bad'}">${escapeHTML(value)} ${valid ? '✓' : '✗'}</span>
            </div>
        `;
    }

    drawPlan() {
        const canvas = byId('client-review-canvas');
        const context = canvas.getContext('2d');
        const { grid } = this.review.project.floorPlan;
        const built = new Set(this.review.construction.built);
        const tileSize = GAME_CONFIG.tileSize;

        context.clearRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = '#101722';
        context.fillRect(0, 0, canvas.width, canvas.height);

        if (!this.spriteImages) this.spriteImages = new Map();

        grid.forEach((row, y) => row.forEach((cell, x) => {
            if (!cell) return;

            const type = TILE_TYPES[cell.type];
            const isBuilt = built.has(y * GAME_CONFIG.width + x);
            const color = `#${type.color.toString(16).padStart(6, '0')}`;

            context.fillStyle = color;
            context.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);

            // Tenta desenhar o SVG
            if (type.sprite) {
                const key = type.sprite;
                let img = this.spriteImages.get(key);

                if (!img) {
                    img = new Image();
                    img.src = key;
                    img.onload = () => this.drawPlan(); // redesenha quando carregar
                    this.spriteImages.set(key, img);
                }

                if (img.complete && img.naturalWidth > 0) {
                    const scale = Math.min(
                        (tileSize - 4) / img.naturalWidth,
                        (tileSize - 4) / img.naturalHeight
                    );
                    const w = img.naturalWidth * scale;
                    const h = img.naturalHeight * scale;
                    const dx = x * tileSize + (tileSize - w) / 2;
                    const dy = y * tileSize + (tileSize - h) / 2;

                    context.save();
                    context.translate(dx + w / 2, dy + h / 2);
                    context.rotate(cell.rotation * Math.PI / 180);
                    context.globalAlpha = isBuilt ? 1 : 0.5;
                    context.drawImage(img, -w / 2, -h / 2, w, h);
                    context.restore();
                }
            }

            // Destaque da borda
            if (isBuilt) {
                context.strokeStyle = '#83d69b';
                context.lineWidth = 3;
                context.strokeRect(
                    x * tileSize + 2,
                    y * tileSize + 2,
                    tileSize - 4,
                    tileSize - 4
                );
            } else {
                context.fillStyle = 'rgba(0, 0, 0, 0.4)';
                context.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
            }

            context.strokeStyle = 'rgba(255, 255, 255, 0.12)';
            context.lineWidth = 1;
            context.strokeRect(x * tileSize, y * tileSize, tileSize, tileSize);
        }));
    }

    selectDecision(decision) {
        if (!this.review) return;

        if (decision === 'approved' && !this.review.results.approved) {
            notify('A obra ainda não atende a todos os critérios para aprovação.');
            return;
        }

        this.review.decision = decision;
        byId('client-review-status').textContent = decision === 'approved'
            ? 'Decisão registrada: obra aprovada.'
            : 'Decisão registrada: ajustes solicitados.';
        byId('client-review-learning-feedback').textContent = decision === 'approved'
            ? 'MR-MPS-SW: os critérios foram verificados e o aceite encerra esta rodada do processo.'
            : 'Melhoria de processo: a resposta registra as pendências para orientar o retrabalho e a próxima validação.';
        byId('export-client-review').classList.remove('hidden');
    }

    exportResponse() {
        if (!this.review?.decision) return;

        const { project, construction, results, decision } = this.review;
        const notes = byId('client-review-notes').value.trim()
            || (decision === 'changes-requested'
                ? `Pendências na validação: ${this.pendingChecks().join(', ') || 'revisar os ajustes acordados com o cliente'}.`
                : '');
        const response = {
            ...project,
            project: {
                ...project.project,
                status: decision
            },
            construction: {
                ...construction,
                days: results.days
            },
            clientReview: {
                decision,
                notes,
                evaluatedAt: new Date().toISOString(),
                checks: {
                    completed: results.completed,
                    withinBudget: results.withinBudget,
                    withinDeadline: results.withinDeadline,
                    requirementsMet: results.requirementsMet,
                    floorsMatch: results.floorsMatch
                }
            }
        };
        const safeName = project.project.name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9_-]+/gi, '_');

        downloadJSON(response, `${safeName}-resposta-cliente.json`);
        notify('Resposta do cliente exportada.');
    }
}
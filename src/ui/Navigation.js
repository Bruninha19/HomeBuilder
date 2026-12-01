export class Navigation {
    static STORAGE_KEY = 'houseBuilder_activeScreen';

    constructor() {
        this.buttons = document.querySelectorAll(
            '[data-screen]'
        );

        this.screens = document.querySelectorAll(
            '.screen'
        );

        this.initialize();
        const savedScreen = sessionStorage.getItem(Navigation.STORAGE_KEY);
        const hasScreen = savedScreen && document.getElementById(savedScreen);
        this.showScreen(hasScreen ? savedScreen : 'client');
    }

    initialize() {
        this.buttons.forEach(button => {
            button.addEventListener('click', () => {
                const screenName = button.dataset.screen;

                this.showScreen(screenName);
            });
        });
    }

    showScreen(screenName) {
        this.screens.forEach(screen => {
            screen.classList.add('hidden');
        });

        this.buttons.forEach(button => {
            button.classList.remove('active');
        });

        const selectedScreen = document.getElementById(
            screenName
        );

        const selectedButton = document.querySelector(
            `[data-screen="${screenName}"]`
        );

        if (!selectedScreen || !selectedButton) {
            console.error(
                `Tela não encontrada: ${screenName}`
            );

            return;
        }

        selectedScreen.classList.remove('hidden');
        selectedButton.classList.add('active');
        sessionStorage.setItem(Navigation.STORAGE_KEY, screenName);
    }
}

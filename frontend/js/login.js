// Configuração de Ambientes
const CONFIG = {
    ambienteAtivo: 'homologacao', // Altere para 'producao' quando for fazer o deploy final
    endpoints: {
        homologacao: 'https://script.google.com/macros/s/AKfycbz_62ACpSK8QD0hyccQ0GbI16fROuIfoFEm1hmLrAmNcbtL0p01VC4NQ-wqi2ZBGpnLAA/exec',
        producao: 'URL_DO_WEBAPP_PLANILHA_1afje7rt-U3nZuWt4a0Eee0SyPpBSnjJcSCQD1udnQr0'
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const label = document.getElementById('ambiente-label');
    if (label) {
        label.innerText = `Ambiente: ${CONFIG.ambienteAtivo}`;
        if (CONFIG.ambienteAtivo === 'homologacao') {
            label.style.color = '#d9534f';
        }
    }
});

document.getElementById('formLogin').addEventListener('submit', async function (e) {
    e.preventDefault();

    const login = document.getElementById('usuario').value.trim();
    const senha = document.getElementById('senha').value.trim();
    const btn = document.getElementById('btnEntrar');
    const erroDiv = document.getElementById('mensagem-erro');

    btn.disabled = true;
    btn.innerText = 'Autenticando...';
    erroDiv.style.display = 'none';

    const urlWebApp = CONFIG.endpoints[CONFIG.ambienteAtivo];

    try {
        const resposta = await fetch(urlWebApp, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ acao: 'login', login, senha })
        });

        const resultado = await resposta.json();

        if (resultado.sucesso) {
            localStorage.setItem('sessaoBarakat', JSON.stringify(resultado.usuario));
            window.location.href = 'painel.html';
        } else {
            erroDiv.innerText = resultado.mensagem || 'Usuário ou senha incorretos.';
            erroDiv.style.display = 'block';
        }
    } catch (error) {
        console.error('Erro ao conectar:', error);
        erroDiv.innerText = 'Erro de conexão com o banco de dados.';
        erroDiv.style.display = 'block';
    } finally {
        btn.disabled = false;
        btn.innerText = 'Entrar no Sistema';
    }
});
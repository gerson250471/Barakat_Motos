// =========================================
// DADOS SIMULADOS (MOCK LOCAL)
// =========================================
let ordensDeServico = [
    { id: 101, placa: 'ABC-1234', modelo: 'Honda CB 300', data: '24/10/2026', total: 250.00 },
    { id: 102, placa: 'XYZ-9876', modelo: 'Yamaha FZ15', data: '25/10/2026', total: 85.00 }
];

const estoquePecas = [
    { id: 1, descricao: 'Capa Banco Bros', valor: 30.00 },
    { id: 2, descricao: 'Kit Relação Completo', valor: 140.00 },
    { id: 3, descricao: 'Óleo Motor 10W30 (1L)', valor: 45.00 },
    { id: 4, descricao: 'Cabo de Embreagem', valor: 35.00 },
    { id: 5, descricao: 'Pastilha de Freio', valor: 55.00 }
];

let pecasSelecionadas = [];

// =========================================
// INICIALIZAÇÃO
// =========================================
document.addEventListener('DOMContentLoaded', () => {
    const sessao = localStorage.getItem('sessaoBarakat');
    
    if (!sessao) {
        alert('Acesso negado. Por favor, faça login.');
        window.location.href = 'index.html';
        return;
    }

    const usuarioLogado = JSON.parse(sessao);
    document.getElementById('nomeUsuario').innerText = usuarioLogado.nome;
    document.getElementById('nivelUsuario').innerText = usuarioLogado.nivel;

    document.getElementById('btnSair').addEventListener('click', (e) => {
        e.preventDefault();
        localStorage.removeItem('sessaoBarakat');
        window.location.href = 'index.html';
    });

    renderizarTabelaOS();
    carregarSelectPecas();
    configurarEventosModal();
});

// =========================================
// TABELA PRINCIPAL DE OS
// =========================================
function renderizarTabelaOS() {
    const tbody = document.querySelector('#tabelaOS tbody');
    tbody.innerHTML = '';

    ordensDeServico.forEach(os => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>#${os.id}</td>
            <td><strong>${os.placa}</strong></td>
            <td>${os.modelo}</td>
            <td>${os.data}</td>
            <td>R$ ${os.total.toFixed(2).replace('.', ',')}</td>
            <td>
                <button style="padding: 5px 10px; cursor: pointer; border: 1px solid #ccc; border-radius: 4px;">Abrir</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// =========================================
// CONTROLE DO MODAL DE NOVA OS
// =========================================
function carregarSelectPecas() {
    const select = document.getElementById('selectPeca');
    select.innerHTML = '<option value="">Selecione uma peça...</option>';

    estoquePecas.forEach(peca => {
        const option = document.createElement('option');
        option.value = peca.id;
        option.textContent = `${peca.descricao} - R$ ${peca.valor.toFixed(2).replace('.', ',')}`;
        select.appendChild(option);
    });
}

function configurarEventosModal() {
    const modal = document.getElementById('modalNovaOS');
    const btnAbrir = document.getElementById('btnNovaOS');
    const btnFechar = document.getElementById('btnFecharModal');
    const btnCancelar = document.getElementById('btnCancelarModal');
    const btnAddPeca = document.getElementById('btnAdicionarPeca');
    const inputMO = document.getElementById('inputMaoObra');
    const form = document.getElementById('formNovaOS');

    const fecharModal = () => {
        modal.classList.remove('aberto');
        form.reset();
        pecasSelecionadas = [];
        renderizarPecasOS();
        atualizarTotalOS();
    };

    btnAbrir.addEventListener('click', () => modal.classList.add('aberto'));
    btnFechar.addEventListener('click', fecharModal);
    btnCancelar.addEventListener('click', fecharModal);

    // Fechar ao clicar fora da caixa do modal
    modal.addEventListener('click', (e) => {
        if (e.target === modal) fecharModal();
    });

    // Adicionar peça à lista da OS
    btnAddPeca.addEventListener('click', () => {
        const idPeca = parseInt(document.getElementById('selectPeca').value);
        const qtd = parseInt(document.getElementById('inputQtdPeca').value);

        if (!idPeca || qtd < 1) {
            alert('Selecione uma peça e informe uma quantidade válida.');
            return;
        }

        const peca = estoquePecas.find(p => p.id === idPeca);
        pecasSelecionadas.push({
            id: peca.id,
            descricao: peca.descricao,
            quantidade: qtd,
            valorUnitario: peca.valor,
            subtotal: peca.valor * qtd
        });

        document.getElementById('selectPeca').value = '';
        document.getElementById('inputQtdPeca').value = 1;

        renderizarPecasOS();
        atualizarTotalOS();
    });

    // Recalcular total ao digitar mão de obra
    inputMO.addEventListener('input', atualizarTotalOS);

    // Salvar Nova OS
    form.addEventListener('submit', (e) => {
        e.preventDefault();

        const placa = document.getElementById('inputPlaca').value.toUpperCase().trim();
        const modelo = document.getElementById('inputModelo').value.trim();
        const total = calcularTotalOS();
        const hoje = new Date().toLocaleDateString('pt-BR');
        const novoId = ordensDeServico.length > 0 ? ordensDeServico[ordensDeServico.length - 1].id + 1 : 101;

        ordensDeServico.unshift({
            id: novoId,
            placa: placa,
            modelo: modelo,
            data: hoje,
            total: total
        });

        renderizarTabelaOS();
        fecharModal();
    });
}

function renderizarPecasOS() {
    const tbody = document.getElementById('corpoPecasOS');
    tbody.innerHTML = '';

    if (pecasSelecionadas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: #888;">Nenhuma peça adicionada.</td></tr>';
        return;
    }

    pecasSelecionadas.forEach((item, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${item.descricao}</td>
            <td>${item.quantidade}</td>
            <td>R$ ${item.valorUnitario.toFixed(2).replace('.', ',')}</td>
            <td>R$ ${item.subtotal.toFixed(2).replace('.', ',')}</td>
            <td><button type="button" class="btn-remover" onclick="removerPeca(${index})">X</button></td>
        `;
        tbody.appendChild(tr);
    });
}

function removerPeca(index) {
    pecasSelecionadas.splice(index, 1);
    renderizarPecasOS();
    atualizarTotalOS();
}

function calcularTotalOS() {
    const totalPecas = pecasSelecionadas.reduce((acc, item) => acc + item.subtotal, 0);
    const maoDeObra = parseFloat(document.getElementById('inputMaoObra').value) || 0;
    return totalPecas + maoDeObra;
}

function atualizarTotalOS() {
    const total = calcularTotalOS();
    document.getElementById('displayTotalOS').innerText = `R$ ${total.toFixed(2).replace('.', ',')}`;
}
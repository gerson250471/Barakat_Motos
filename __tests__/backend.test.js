const crypto = require('crypto');
const { gerarHash, validarLogin, salvarOS, listarEstoque, listarOS } = require('../backend/api.js');

// Mock do Utilities do Google Apps Script usando SHA-256 real do Node
global.Utilities = {
  DigestAlgorithm: { SHA_256: 'sha256' },
  Charset: { UTF_8: 'utf8' },
  computeDigest: jest.fn((alg, texto) => {
    return Array.from(crypto.createHash('sha256').update(texto, 'utf8').digest());
  })
};

// Mocks globais do Google Workspace
global.ContentService = {
  createTextOutput: jest.fn().mockReturnThis(),
  setMimeType: jest.fn().mockReturnThis(),
  MimeType: { JSON: 'application/json' }
};

// Mocks individuais para cada aba
const mockUsuariosValues = jest.fn();
const mockCabecalhoValues = jest.fn();
const mockCabecalhoAppend = jest.fn();
const mockItensAppend = jest.fn();
const mockEstoqueValues = jest.fn();
const mockEstoqueSetValue = jest.fn();
const mockEstoqueGetRange = jest.fn(() => ({ setValue: mockEstoqueSetValue }));
const mockMotosValues = jest.fn();

const abasMock = {
  Usuarios: {
    getDataRange: () => ({ getValues: mockUsuariosValues })
  },
  OS_Cabecalho: {
    getDataRange: () => ({ getValues: mockCabecalhoValues }),
    appendRow: mockCabecalhoAppend
  },
  OS_Itens: {
    appendRow: mockItensAppend
  },
  Estoque: {
    getDataRange: () => ({ getValues: mockEstoqueValues }),
    getRange: mockEstoqueGetRange
  },
  Motos: {
    getDataRange: () => ({ getValues: mockMotosValues })
  }
};

global.SpreadsheetApp = {
  getActiveSpreadsheet: jest.fn(() => ({
    getSheetByName: jest.fn((nome) => abasMock[nome])
  }))
};

describe('Autenticação de Usuários (validarLogin)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsuariosValues.mockReturnValue([
      ['ID_Usuario', 'Nome', 'Login', 'Senha', 'Nivel_Acesso'],
      [1, 'Mecânico Chefe', 'admin', gerarHash('admin', '123'), 'Admin'],
      [2, 'Ajudante João', 'joao', gerarHash('joao', 'senha1'), 'Ajudante']
    ]);
  });

  test('Deve retornar sucesso com credenciais válidas do admin', () => {
    validarLogin('admin', '123');
    expect(global.ContentService.createTextOutput).toHaveBeenCalledWith(JSON.stringify({
      sucesso: true,
      usuario: { id: 1, nome: 'Mecânico Chefe', nivel: 'Admin' }
    }));
  });

  test('Deve retornar sucesso com credenciais válidas do ajudante', () => {
    validarLogin('joao', 'senha1');
    expect(global.ContentService.createTextOutput).toHaveBeenCalledWith(JSON.stringify({
      sucesso: true,
      usuario: { id: 2, nome: 'Ajudante João', nivel: 'Ajudante' }
    }));
  });

  test('Deve retornar erro com senha incorreta', () => {
    validarLogin('admin', 'senha_errada');
    expect(global.ContentService.createTextOutput).toHaveBeenCalledWith(JSON.stringify({
      sucesso: false,
      mensagem: 'Credenciais inválidas'
    }));
  });

  test('Deve retornar erro com usuário inexistente', () => {
    validarLogin('hacker', '123');
    expect(global.ContentService.createTextOutput).toHaveBeenCalledWith(JSON.stringify({
      sucesso: false,
      mensagem: 'Credenciais inválidas'
    }));
  });
});

describe('Ordens de Serviço (salvarOS)', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockCabecalhoValues.mockReturnValue([
      ['ID_OS', 'Placa', 'Data_Entrada', 'Data_Saida', 'Status', 'Valor_MO', 'Total_OS', 'ID_Mecanico'],
      [101, 'ABC-1234', '20/11/2026', '', 'Aberta', 50, 150, 1]
    ]);

    mockEstoqueValues.mockReturnValue([
      ['ID_Peca', 'Descricao', 'Quantidade', 'Valor_Custo', 'Valor_Venda'],
      [1, 'Capa Banco Bros', 10, 15, 30],
      [2, 'Óleo Motor 10W30', 5, 25, 45]
    ]);
  });

  test('Deve salvar OS com peças, mão de obra e dar baixa no estoque', () => {
    const novaOS = {
      placa: 'xyz-9876',
      modelo: 'Honda Bros 160',
      dataEntrada: '23/11/2026',
      valorMO: 50,
      idMecanico: 1,
      itens: [
        { idPeca: 1, quantidade: 2, valorUnitario: 30 },
        { idPeca: 2, quantidade: 1, valorUnitario: 45 }
      ]
    };

    salvarOS(novaOS);

    expect(mockCabecalhoAppend).toHaveBeenCalledWith([
      102, 'XYZ-9876', '23/11/2026', '', 'Aberta', 50, 155, 1
    ]);
    expect(mockItensAppend).toHaveBeenCalledTimes(2);
    expect(mockItensAppend).toHaveBeenNthCalledWith(1, [102, 1, 2, 30, 60]);
    expect(mockItensAppend).toHaveBeenNthCalledWith(2, [102, 2, 1, 45, 45]);
    expect(mockEstoqueGetRange).toHaveBeenNthCalledWith(1, 2, 3);
    expect(mockEstoqueSetValue).toHaveBeenNthCalledWith(1, 8);
    expect(mockEstoqueGetRange).toHaveBeenNthCalledWith(2, 3, 3);
    expect(mockEstoqueSetValue).toHaveBeenNthCalledWith(2, 4);
    expect(global.ContentService.createTextOutput).toHaveBeenCalledWith(JSON.stringify({
      sucesso: true,
      idOS: 102,
      totalOS: 155
    }));
  });

  test('Deve bloquear gravação se estoque for insuficiente', () => {
    const osSemEstoque = {
      placa: 'DEF-1111',
      modelo: 'Yamaha FZ15',
      valorMO: 40,
      itens: [
        { idPeca: 2, quantidade: 10, valorUnitario: 45 }
      ]
    };

    salvarOS(osSemEstoque);

    expect(mockCabecalhoAppend).not.toHaveBeenCalled();
    expect(mockItensAppend).not.toHaveBeenCalled();
    expect(mockEstoqueSetValue).not.toHaveBeenCalled();
    expect(global.ContentService.createTextOutput).toHaveBeenCalledWith(JSON.stringify({
      sucesso: false,
      mensagem: 'Estoque insuficiente para a peça ID 2.'
    }));
  });

  test('Deve retornar erro se placa ou modelo não forem informados', () => {
    salvarOS({ placa: '', modelo: 'CB 300', valorMO: 30, itens: [] });

    expect(mockCabecalhoAppend).not.toHaveBeenCalled();
    expect(global.ContentService.createTextOutput).toHaveBeenCalledWith(JSON.stringify({
      sucesso: false,
      mensagem: 'Placa e modelo são obrigatórios.'
    }));
  });
});

describe('Leitura de Dados (listarEstoque e listarOS)', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockEstoqueValues.mockReturnValue([
      ['ID_Peca', 'Descricao', 'Quantidade', 'Valor_Custo', 'Valor_Venda'],
      [1, 'Capa Banco Bros', 10, 15, 30],
      [2, 'Óleo Motor 10W30', 5, 25, 45]
    ]);

    mockMotosValues.mockReturnValue([
      ['Placa', 'Modelo', 'Cliente_Nome', 'Cliente_Telefone'],
      ['ABC-1234', 'Honda CB 300', 'Carlos', '12999990000'],
      ['XYZ-9876', 'Yamaha FZ15', 'Marcos', '12988880000']
    ]);

    mockCabecalhoValues.mockReturnValue([
      ['ID_OS', 'Placa', 'Data_Entrada', 'Data_Saida', 'Status', 'Valor_MO', 'Total_OS', 'ID_Mecanico'],
      [101, 'ABC-1234', '20/11/2026', '', 'Aberta', 50, 150, 1],
      [102, 'XYZ-9876', '21/11/2026', '22/11/2026', 'Fechada', 40, 85, 1]
    ]);
  });

  test('Deve listar todas as peças do estoque', () => {
    listarEstoque();

    expect(global.ContentService.createTextOutput).toHaveBeenCalledWith(JSON.stringify({
      sucesso: true,
      estoque: [
        { id: 1, descricao: 'Capa Banco Bros', quantidade: 10, valorCusto: 15, valorVenda: 30 },
        { id: 2, descricao: 'Óleo Motor 10W30', quantidade: 5, valorCusto: 25, valorVenda: 45 }
      ]
    }));
  });

  test('Deve listar todas as OS enriquecidas com o modelo da moto', () => {
    listarOS();

    expect(global.ContentService.createTextOutput).toHaveBeenCalledWith(JSON.stringify({
      sucesso: true,
      ordens: [
        { id: 101, placa: 'ABC-1234', modelo: 'Honda CB 300', dataEntrada: '20/11/2026', dataSaida: '', status: 'Aberta', valorMO: 50, total: 150, idMecanico: 1 },
        { id: 102, placa: 'XYZ-9876', modelo: 'Yamaha FZ15', dataEntrada: '21/11/2026', dataSaida: '22/11/2026', status: 'Fechada', valorMO: 40, total: 85, idMecanico: 1 }
      ]
    }));
  });

  test('Deve filtrar OS apenas pelo status Aberta', () => {
    listarOS('Aberta');

    expect(global.ContentService.createTextOutput).toHaveBeenCalledWith(JSON.stringify({
      sucesso: true,
      ordens: [
        { id: 101, placa: 'ABC-1234', modelo: 'Honda CB 300', dataEntrada: '20/11/2026', dataSaida: '', status: 'Aberta', valorMO: 50, total: 150, idMecanico: 1 }
      ]
    }));
  });
});
function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const acao = payload.acao;

    if (acao === "login") {
      return validarLogin(payload.login, payload.senha);
    }

    if (acao === "salvar_os") {
      return salvarOS(payload.dados);
    }

    if (acao === "listar_estoque") {
      return listarEstoque();
    }

    if (acao === "listar_os") {
      return listarOS(payload.status);
    }

    return responderJSON({ sucesso: false, erro: "Ação não reconhecida" });

  } catch (erro) {
    return responderJSON({ sucesso: false, erro: erro.message });
  }
}

function responderJSON(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto))
    .setMimeType(ContentService.MimeType.JSON);
}

function listarEstoque() {
  const abaEstoque = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Estoque");
  const dados = abaEstoque.getDataRange().getValues();
  const estoque = [];

  for (let i = 1; i < dados.length; i++) {
    const [id, descricao, quantidade, valorCusto, valorVenda] = dados[i];
    if (!id && !descricao) continue;

    estoque.push({
      id: Number(id),
      descricao: String(descricao),
      quantidade: Number(quantidade) || 0,
      valorCusto: Number(valorCusto) || 0,
      valorVenda: Number(valorVenda) || 0
    });
  }

  return responderJSON({
    sucesso: true,
    estoque: estoque
  });
}

function listarOS(statusFiltro) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const abaCabecalho = ss.getSheetByName("OS_Cabecalho");
  const abaMotos = ss.getSheetByName("Motos");

  // Mapa Placa -> Modelo para enriquecer a listagem
  const mapaModelos = {};
  if (abaMotos) {
    const dadosMotos = abaMotos.getDataRange().getValues();
    for (let i = 1; i < dadosMotos.length; i++) {
      const [placa, modelo] = dadosMotos[i];
      if (placa) {
        mapaModelos[String(placa).toUpperCase()] = String(modelo || "");
      }
    }
  }

  const dadosCabecalho = abaCabecalho.getDataRange().getValues();
  const ordens = [];

  for (let i = 1; i < dadosCabecalho.length; i++) {
    const [id, placa, dataEntrada, dataSaida, status, valorMO, totalOS, idMecanico] = dadosCabecalho[i];
    if (!id) continue;

    if (statusFiltro && String(status).toLowerCase() !== String(statusFiltro).toLowerCase()) {
      continue;
    }

    const placaFormatada = String(placa).toUpperCase();
    ordens.push({
      id: Number(id),
      placa: placaFormatada,
      modelo: mapaModelos[placaFormatada] || "",
      dataEntrada: String(dataEntrada),
      dataSaida: String(dataSaida || ""),
      status: String(status),
      valorMO: Number(valorMO) || 0,
      total: Number(totalOS) || 0,
      idMecanico: idMecanico || ""
    });
  }

  return responderJSON({
    sucesso: true,
    ordens: ordens
  });
}

function salvarOS(dadosOS) {
  if (!dadosOS || !dadosOS.placa || !dadosOS.modelo) {
    return responderJSON({
      sucesso: false,
      mensagem: "Placa e modelo são obrigatórios."
    });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const abaCabecalho = ss.getSheetByName("OS_Cabecalho");
  const abaItens = ss.getSheetByName("OS_Itens");
  const abaEstoque = ss.getSheetByName("Estoque");

  const itens = dadosOS.itens || [];
  const dadosEstoque = abaEstoque.getDataRange().getValues();

  // 1. Validar estoque antes de gravar qualquer dado
  const atualizacoesEstoque = [];
  for (let item of itens) {
    let linhaEncontrada = -1;
    let qtdAtual = 0;

    for (let i = 1; i < dadosEstoque.length; i++) {
      if (Number(dadosEstoque[i][0]) === Number(item.idPeca)) {
        linhaEncontrada = i + 1;
        qtdAtual = Number(dadosEstoque[i][2]);
        break;
      }
    }

    if (linhaEncontrada === -1) {
      return responderJSON({
        sucesso: false,
        mensagem: `Peça ID ${item.idPeca} não encontrada no estoque.`
      });
    }

    if (qtdAtual < item.quantidade) {
      return responderJSON({
        sucesso: false,
        mensagem: `Estoque insuficiente para a peça ID ${item.idPeca}.`
      });
    }

    atualizacoesEstoque.push({
      linha: linhaEncontrada,
      novaQuantidade: qtdAtual - item.quantidade
    });
  }

  // 2. Gerar novo ID da OS
  const dadosCabecalho = abaCabecalho.getDataRange().getValues();
  let novoIdOS = 101;
  if (dadosCabecalho.length > 1) {
    const ultimoId = Number(dadosCabecalho[dadosCabecalho.length - 1][0]);
    novoIdOS = isNaN(ultimoId) ? 101 : ultimoId + 1;
  }

  // 3. Calcular totais
  const valorMO = Number(dadosOS.valorMO) || 0;
  const totalPecas = itens.reduce((acc, item) => acc + (item.quantidade * item.valorUnitario), 0);
  const totalOS = totalPecas + valorMO;
  const dataEntrada = dadosOS.dataEntrada || new Date().toLocaleDateString("pt-BR");

  // 4. Gravar em OS_Cabecalho
  abaCabecalho.appendRow([
    novoIdOS,
    dadosOS.placa.toUpperCase(),
    dataEntrada,
    "",
    "Aberta",
    valorMO,
    totalOS,
    dadosOS.idMecanico || ""
  ]);

  // 5. Gravar em OS_Itens
  for (let item of itens) {
    const subtotal = item.quantidade * item.valorUnitario;
    abaItens.appendRow([
      novoIdOS,
      item.idPeca,
      item.quantidade,
      item.valorUnitario,
      subtotal
    ]);
  }

  // 6. Dar baixa no Estoque (Coluna 3 = Quantidade)
  for (let att of atualizacoesEstoque) {
    abaEstoque.getRange(att.linha, 3).setValue(att.novaQuantidade);
  }

  return responderJSON({
    sucesso: true,
    idOS: novoIdOS,
    totalOS: totalOS
  });
}

function doOptions(e) {
  return ContentService.createTextOutput("")
    .setMimeType(ContentService.MimeType.TEXT);
}

// Gerar Hash
function gerarHash(login, senha) {
  const texto = `${String(login).trim().toLowerCase()}:${String(senha)}`;
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    texto,
    Utilities.Charset.UTF_8
  );
  return bytes
    .map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, "0"))
    .join("");
}

function validarLogin(loginUser, senhaUser) {
  if (!loginUser || !senhaUser) {
    return responderJSON({
      sucesso: false,
      mensagem: "Login e senha são obrigatórios"
    });
  }

  const aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Usuarios");
  const dados = aba.getDataRange().getValues();
  const loginNormalizado = String(loginUser).trim().toLowerCase();
  const hashRecebido = gerarHash(loginNormalizado, senhaUser);

  for (let i = 1; i < dados.length; i++) {
    let [id, nome, loginSheet, senhaHashSheet, nivel] = dados[i];

    if (
      loginNormalizado === String(loginSheet).trim().toLowerCase() &&
      hashRecebido === String(senhaHashSheet).trim()
    ) {
      return responderJSON({
        sucesso: true,
        usuario: { id, nome, nivel }
      });
    }
  }

  return responderJSON({
    sucesso: false,
    mensagem: "Credenciais inválidas"
  });
}

// Exportação para testes locais com Jest
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    gerarHash,
    validarLogin,
    salvarOS,
    listarEstoque,
    listarOS,
    doPost
  };
}
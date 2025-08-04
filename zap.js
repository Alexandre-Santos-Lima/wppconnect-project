const wppconnect        = require('@wppconnect-team/wppconnect');
const { handleMessage } = require('./backend.js');
const { healthcheck }   = require('./Healthcheck.js');
const path              = require('path');
const express           = require('express');
const http              = require('http');
const request           = require('request');
const app               = express();
const server            = http.createServer(app);
const port              = 8000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function gerarPossiveisNumeros(numeroLimpo) {
  if (!numeroLimpo.startsWith('55')) {
    return [numeroLimpo];
  }

  const ddd = numeroLimpo.substring(2, 4);
  const restante = numeroLimpo.substring(4);

  let numeros = [];

  if (restante.length === 9 && restante.startsWith('9')) {
    numeros.push(`55${ddd}${restante}`);         
    numeros.push(`55${ddd}${restante.slice(1)}`); 
  } else if (restante.length === 8) {
    numeros.push(`55${ddd}9${restante}`); 
    numeros.push(`55${ddd}${restante}`);  
  } else {
    numeros.push(numeroLimpo); 
  }

  return [...new Set(numeros)];
}

async function validarEEnviar(client, numeroBruto, enviarFunc) {
  const original = numeroBruto.trim();

  if (original.endsWith('@g.us')) {
    return [await enviarFunc(original)];
  }

  const numeroLimpo = original.replace(/\D/g, '');

  const possiveisNumeros = gerarPossiveisNumeros(numeroLimpo);

  const resultados = [];

  for (const num of possiveisNumeros) {
    const jid = num + '@c.us';
    try {
      const status = await client.checkNumberStatus(jid);

      if (status?.canReceiveMessage && status?.numberExists) {
        const resposta = await enviarFunc(jid);
        resultados.push({ numero: jid, status: 'enviado', resposta });
      } else {
        resultados.push({ numero: jid, status: 'inválido' });
      }
    } catch (e) {
      resultados.push({ numero: jid, status: 'erro', erro: e.message });
    }
  }

  if (resultados.every(r => r.status !== 'enviado')) {
    throw new Error('Nenhum número válido para envio');
  }

  return resultados;
}

let qrCodeMostrado = false;

wppconnect.create({
  session: 'sessionName',
  catchQR: (base64Qr, asciiQR, attempts, urlCode) => {
    if (qrCodeMostrado) return;

    console.log('QR Code gerado, attempts:', attempts);

    qrCodeMostrado = true;
  },
  statusFind: (statusSession, session) => {
    console.log('Status Session:', statusSession);
    console.log('Session name:', session);
  },
  headless: true,
  devtools: false,
  useChrome: true,
  browserArgs: ['--no-sandbox', '--disable-setuid-sandbox'],
  puppeteerOptions: {
    userDataDir: 'tokens/sessionName'
  },
  autoClose: false,
  waitForLogin: true,
  messagePreprocessor: {
    includeMe: true
  }
})
.then((client) => start(client))
.catch((error) => console.error('Erro ao iniciar WPPConnect:', error));


async function start(client) {
  console.log('iniciando bot....');

  healthcheck(app, client);

  client.onAnyMessage(async (msg) => {
    try {
      const parsedMsg = await handleMessage(client, msg);

      request({
        method: 'POST',
        url: 'http://neightn.paulapeclat.com.br:5678/webhook/connect',
        headers: { 'Content-Type': 'application/json' },
        json: parsedMsg,
      }, (error, response) => {
        if (error) {
          console.error('Erro ao enviar para o n8n:', error);
        } else {
          console.log('Mensagem enviada para n8n com sucesso:', response.body);
        }
      });

    } catch (e) {
      console.error('Erro geral ao processar mensagem recebida:', e);
    }
  });
  
  async function enviarComValidacao(req, res, acaoEnvio) {
    const number = req.body.number;
    if (!number) {
      return res.status(400).json({ status: false, message: 'Número não fornecido' });
    }

    try {
      const resultados = await validarEEnviar(client, number, acaoEnvio);

      res.status(200).json({
        status: true,
        message: 'Mensagem enviada (para números possíveis)',
        detalhes: resultados
      });
    } catch (error) {
      res.status(500).json({
        status: false,
        message: 'Erro ao enviar mensagem',
        error: error.toString()
      });
    }
  }

  app.post('/send-message', async (req, res) => {
    const { message } = req.body;
    if (!message) return res.status(400).json({ status: false, message: 'Mensagem não fornecida' });

    await enviarComValidacao(req, res, async (numero) => {
      await client.startTyping(numero);
      await new Promise(resolve => setTimeout(resolve, 2000));
      const resposta = await client.sendText(numero, message);
      await client.stopTyping(numero);
      return resposta;
    });
  });

  app.post('/send-lembrete-aula', async (req, res) => {
    const { number, date, hora, link } = req.body;
    if (!date || !hora || !link) {
      return res.status(400).json({ status: false, message: 'Data, hora ou link não fornecidos' });
    }

    const message = `Olá!\n\n🌟 Estou enviando esta mensagem para confirmar a aula de programação agendada.\n\n📅 Data: Amanhã (${date})\n⏰ Hora: ${hora}\n💻 Plataforma: Meet (não precisa baixar)\n🔗 Link de Acesso: ${link}\n\nSe houver qualquer dúvida, por favor, me avise.\n\nCom carinho,\nProf Paula\n📱 21 96854-8406\n✉ paula.peclat@hotmail.com\n🔗 Instagram: @profgamedev.paulapeclat`;

    await enviarComValidacao(req, res, async (numero) => {
      await client.startTyping(numero);
      await new Promise(resolve => setTimeout(resolve, 2500));
      const resposta = await client.sendText(numero, message);
      await client.stopTyping(numero);
      return resposta;
    });
  });

  app.post('/send-list', async (req, res) => {
    await enviarComValidacao(req, res, async (numero) => {
      const resposta = await client.sendListMessage(numero, {
        title: '',
        description: 'Deseja falar com a prof?',
        buttonText: 'Escolha uma opção',
        sections: [
          {
            title: 'Atendimento',
            rows: [
              {
                rowId: 'falar_prof',
                title: 'Falar diretamente com a professora',
              },
              {
                rowId: 'ativar_agente',
                title: 'Ativar Agente',
              }
            ]
          }
        ]
      });
      return resposta;
    });
  });

  const arquivos = [
    { endpoint: '/send-sticker', tipo: 'sticker', path: 'stickers/playaula.webp' },
    { endpoint: '/send-valores-roblox', tipo: 'image', path: 'documentos/Valores Roblox.png' },
    { endpoint: '/send-certificado-roblox', tipo: 'file', path: 'documentos/Certificado primeira etapa Roblox Studio-1.pdf' },
    { endpoint: '/send-plano-roblox', tipo: 'file', path: 'documentos/Plano de Curso Prog Roblox.pdf' },
    { endpoint: '/send-valores-py', tipo: 'file', path: 'documentos/Valores Py.pdf' },
    { endpoint: '/send-certificado-py', tipo: 'file', path: 'documentos/Certificado Py.pdf' },
    { endpoint: '/send-plano-py', tipo: 'file', path: 'documentos/Plano de Curso em Py- Arcade web.pdf' },
    { endpoint: '/send-valores-js', tipo: 'image', path: 'documentos/Valores JS.png' },
    { endpoint: '/send-certificado-js', tipo: 'file', path: 'documentos/Certificado JS.pdf' },
    { endpoint: '/send-plano-js', tipo: 'file', path: 'documentos/Plano de Cruso em JS- Blocos Visuais.pdf' }
  ];

  for (const { endpoint, tipo, path: filePath } of arquivos) {
    app.post(endpoint, async (req, res) => {
      await enviarComValidacao(req, res, async (numero) => {
        const absolutePath = path.resolve(__dirname, filePath);
        switch (tipo) {
          case 'sticker': return await client.sendImageAsSticker(numero, absolutePath);
          case 'image': return await client.sendImage(numero, absolutePath);
          case 'file': return await client.sendFile(numero, absolutePath);
        }
      });
    });
  }
}

server.listen(port, () => {
  console.log('Rodando na porta*: ' + port);
});
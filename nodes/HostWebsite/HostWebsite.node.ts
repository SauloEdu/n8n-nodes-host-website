import { IExecuteFunctions } from 'n8n-workflow';
import {
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	NodeOperationError,
} from 'n8n-workflow';
import { promisify } from 'util';
import { exec } from 'child_process';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import extract from 'extract-zip';

const execPromise = promisify(exec);

// =======================================================================
// NOVA FUNÇÃO: VERIFICAÇÃO DE AMBIENTE DOCKER
// =======================================================================
async function verifyDockerEnvironment(context: IExecuteFunctions): Promise<void> {
	try {
		// 1. Verifica se o comando 'docker' existe
		await execPromise('docker --version');
	} catch (error) {
		// Se falhar, o Docker CLI não está instalado ou não está no PATH
		throw new NodeOperationError(context.getNode(), 'ERRO DE AMBIENTE: O comando "docker" não foi encontrado.\n\nSe o seu n8n está rodando em um contêiner Docker, peça ao seu administrador para recriar o contêiner do n8n usando um Dockerfile customizado para instalar o Docker CLI e mapear o Docker Socket.\n\nExemplo de Dockerfile:\nFROM n8nio/n8n:latest\nUSER root\nRUN apk add --no-cache docker-cli\nUSER node\n\nComando de execução sugerido:\ndocker run ... -v /var/run/docker.sock:/var/run/docker.sock ...');
	}

	try {
		// 2. Verifica se o Docker Socket está acessível
		await fs.stat('/var/run/docker.sock');
	} catch (error) {
		// Se falhar, o socket não foi montado no contêiner
		throw new NodeOperationError(context.getNode(), 'ERRO DE AMBIENTE: O Docker CLI foi encontrado, mas não consegue se conectar ao motor do Docker.\n\nSe o seu n8n está rodando em um contêiner Docker, peça ao seu administrador para garantir que o Docker Socket do servidor está sendo compartilhado com o contêiner do n8n.\n\nAdicione a seguinte flag ao comando `docker run`:\n-v /var/run/docker.sock:/var/run/docker.sock');
	}
}


// =======================================================================
// LÓGICA DO MODO 'CRIAR'
// =======================================================================
async function executeCreateMode(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
	await verifyDockerEnvironment(context); // Executa a verificação
	const items = context.getInputData();
	const returnData: INodeExecutionData[] = [];

	for (let i = 0; i < items.length; i++) {
		try {
			const binaryPropertyName = context.getNodeParameter('binaryPropertyName', i, '') as string;
			const domainName = context.getNodeParameter('domainName', i, '') as string;
			const performanceLimits = context.getNodeParameter('performanceLimits', i) as { cpuLimit?: string; memoryLimit?: string; };

			if (!domainName) {
				throw new NodeOperationError(context.getNode(), 'O campo Domínio do Site é obrigatório.');
			}

			if (!items[i].binary || !items[i].binary![binaryPropertyName]) {
				throw new NodeOperationError(context.getNode(), `Nenhum arquivo .zip encontrado na propriedade binária '${binaryPropertyName}'`);
			}

			const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'n8n-host-website-'));
			const binaryData = items[i].binary![binaryPropertyName];
			const fileName = binaryData.fileName ?? `upload-${Date.now()}.zip`;
			const zipPath = path.join(tempDir, fileName);
			const extractPath = path.join(tempDir, 'source');

			await fs.writeFile(zipPath, await context.helpers.getBinaryDataBuffer(i, binaryPropertyName));
			await extract(zipPath, { dir: extractPath });

			const dockerfileContent = `
FROM node:18-alpine
WORKDIR /app
COPY . .
RUN npm install --legacy-peer-deps
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
`;
			await fs.writeFile(path.join(extractPath, 'Dockerfile'), dockerfileContent);

			const containerName = `${domainName.replace(/\./g, '-')}-hospedagem`;
			const imageName = `${containerName}-img:${Date.now()}`;

			const cpuFlag = performanceLimits.cpuLimit ? `--cpus="${performanceLimits.cpuLimit}"` : '';
			const memoryFlag = performanceLimits.memoryLimit ? `--memory="${performanceLimits.memoryLimit}"` : '';

			await execPromise(`docker build -t ${imageName} .`, { cwd: extractPath });
			const { stdout: runStdout } = await execPromise(`docker run -d --name ${containerName} ${cpuFlag} ${memoryFlag} --restart unless-stopped ${imageName}`);

			returnData.push({
				json: {
					success: true,
					message: 'Site criado e hospedado com sucesso!',
					containerName: containerName,
					containerId: runStdout.trim(),
					domain: domainName,
					limits: performanceLimits,
				},
			});

		} catch (error) {
			if (context.continueOnFail()) {
				const errorMessage = error instanceof Error ? error.message : 'Um erro desconhecido ocorreu.';
				returnData.push({ json: { error: errorMessage }, pairedItem: { item: i } });
				continue;
			}
			throw error;
		}
	}
	return [returnData];
}

// =======================================================================
// LÓGICA DO MODO 'GERENCIAR'
// =======================================================================
async function executeManageMode(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
	await verifyDockerEnvironment(context); // Executa a verificação
	const operation = context.getNodeParameter('manageOperation', 0) as string;

	if (operation === 'list') {
		try {
			const { stdout } = await execPromise('docker ps -a --filter "name=-hospedagem" --format "{{json .}}"');
			if (!stdout) {
				return [context.helpers.returnJsonArray([{ message: 'Nenhum site hospedado foi encontrado.' }])];
			}
			const containers = stdout.trim().split('\n').map(line => JSON.parse(line));
			return [context.helpers.returnJsonArray(containers)];
		} catch (error) {
			throw new NodeOperationError(context.getNode(), error as Error, { description: 'Falha ao listar os contêineres.' });
		}
	}

	if (operation === 'delete') {
		const containerId = context.getNodeParameter('containerIdToDelete', 0, '') as string;
		try {
			const { stdout: inspectOut } = await execPromise(`docker inspect ${containerId} --format "{{.Name}}"`);
			const containerName = inspectOut.trim().replace(/^\//, '');

			if (!containerName.endsWith('-hospedagem')) {
				throw new NodeOperationError(context.getNode(), `O contêiner ${containerId} não é um site gerenciado por este nó.`);
			}

			await execPromise(`docker stop ${containerId}`);
			await execPromise(`docker rm ${containerId}`);

			return [context.helpers.returnJsonArray([{ success: true, message: `Site ${containerName} (${containerId}) deletado com sucesso.` }])];

		} catch (error) {
			if (error instanceof NodeOperationError) throw error;
			throw new NodeOperationError(context.getNode(), error as Error, { description: `Falha ao deletar o contêiner ${containerId}. Verifique se o ID está correto.` });
		}
	}

	return [context.helpers.returnJsonArray([])];
}


// =======================================================================
// DEFINIÇÃO DA CLASSE DO NÓ
// =======================================================================
export class HostWebsite implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Host Website',
		name: 'hostWebsite',
		icon: 'fa:server',
		group: ['transform'],
		version: 1,
		description: 'Cria e gerencia sites hospedados em contêineres Docker.',
		defaults: {
			name: 'Host Website',
		},
		inputs: ['main'] as any,
		outputs: ['main'] as any,
		properties: [
			{
				displayName: 'Modo de Operação',
				name: 'mode',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Criar um Novo Site',
						value: 'create',
					},
					{
						name: 'Gerenciar Sites Existentes',
						value: 'manage',
					},
				],
				default: 'create',
			},
			{
				displayName: 'Nome da Propriedade Binária',
				name: 'binaryPropertyName',
				type: 'string',
				default: 'data',
				required: true,
				displayOptions: {
					show: {
						mode: ['create'],
					},
				},
				description: 'O nome da propriedade binária que contém o arquivo .zip do site.',
			},
			{
				displayName: 'Domínio do Site (ex: meu-site.com)',
				name: 'domainName',
				type: 'string',
				default: '',
				required: true,
				displayOptions: {
					show: {
						mode: ['create'],
					},
				},
				description: 'O domínio ou subdomínio que será usado para acessar o site.',
			},
			{
				displayName: 'Tutorial de Configuração do Domínio',
				name: 'dnsNotice',
				type: 'notice',
				default: '1. Acesse o painel de controle do seu provedor de domínio.\n2. Vá para a seção de gerenciamento de DNS.\n3. Crie um novo registro do tipo "A".\n4. No campo "Host" ou "Nome", coloque "@" (para o domínio principal) ou o nome do subdomínio (ex: "blog").\n5. No campo "Aponta para" ou "Valor", insira o endereço IP público deste servidor.\n6. Salve e aguarde a propagação (pode levar algumas horas).\n\nAVANÇADO: Para hospedar múltiplos sites, você precisará de um Reverse Proxy (como Nginx ou Caddy) para direcionar o tráfego do domínio para a porta correta do contêiner.',
				displayOptions: {
					show: {
						mode: ['create'],
					},
				},
			},
			{
				displayName: 'Limites de Desempenho',
				name: 'performanceLimits',
				type: 'collection',
				placeholder: 'Adicionar Limite',
				default: {},
				displayOptions: {
					show: {
						mode: ['create'],
					},
				},
				options: [
					{
						displayName: 'Limite de CPU (Cores)',
						name: 'cpuLimit',
						type: 'string',
						default: '0.5',
						description: 'Ex: "0.5" para meio core, "1" para 1 core completo.',
					},
					{
						displayName: 'Limite de Memória (RAM)',
						name: 'memoryLimit',
						type: 'string',
						default: '512m',
						description: 'Ex: "512m" para 512 Megabytes, "1g" para 1 Gigabyte.',
					},
				],
			},
			{
				displayName: 'Operação de Gerenciamento',
				name: 'manageOperation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						mode: ['manage'],
					},
				},
				options: [
					{
						name: 'Listar Todos os Sites',
						value: 'list',
					},
					{
						name: 'Deletar um Site',
						value: 'delete',
					},
				],
				default: 'list',
			},
			{
				displayName: 'ID do Contêiner para Deletar',
				name: 'containerIdToDelete',
				type: 'string',
				default: '',
				required: true,
				displayOptions: {
					show: {
						mode: ['manage'],
						manageOperation: ['delete'],
					},
				},
				description: 'O ID completo ou os primeiros 12 caracteres do contêiner a ser deletado.',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const mode = this.getNodeParameter('mode', 0) as string;

		if (mode === 'create') {
			return executeCreateMode(this);
		}

		if (mode === 'manage') {
			return executeManageMode(this);
		}

		return [this.helpers.returnJsonArray([])];
	}
}
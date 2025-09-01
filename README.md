# 🌐 n8n-nodes-host-website

Um **nó para o n8n** que permite **hospedar sites diretamente a partir de arquivos `.zip`** em **contêineres Docker seguros**.  
Ideal para subir rapidamente projetos estáticos sem depender de servidores externos.

---

## ⚠️ Requisitos
- É necessário ter o **Docker** instalado e em execução na mesma máquina que sua instância do **n8n**.

---

## 📦 Instalação
1. Na sua instância do **n8n**, vá até:  
   `Settings > Community Nodes`
2. Clique em **Install a community node**  
3. Procure por **`n8n-nodes-host-website`** e clique em **Install**

---

## 🚀 Como Usar
Este nó possui dois modos principais de operação:

### 🔹 Criar um Novo Site
Permite **fazer upload de um projeto web (.zip)** e hospedá-lo em um novo contêiner Docker.

**Parâmetros:**
- **Nome da Propriedade Binária** → Nome da propriedade que contém o `.zip` (geralmente `data`)  
- **Domínio do Site** → Domínio/subdomínio usado para acessar o site (ex: `meu-projeto.com`)  
  > O contêiner será nomeado com base neste domínio.

**Limites de Desempenho:**
- **CPU (Cores):** limite de CPU para o contêiner (ex: `0.5` para meio core)  
- **Memória (RAM):** limite de RAM para o contêiner (ex: `512m`)

📘 O nó também inclui um **tutorial de configuração DNS** para ajudar a apontar o domínio para o servidor n8n.

---

### 🔹 Gerenciar Sites Existentes
Permite **listar** e **remover** sites já hospedados com este nó.

**Operações:**
- **Listar Todos os Sites** → retorna todos os contêineres criados (sufixo `-hospedagem`)  
  Inclui: `ID`, `nome`, `status`, `imagem`  
- **Deletar um Site** → para e remove permanentemente um contêiner.  
  > É necessário fornecer o **ID do contêiner**, obtido pela listagem.

---

## 📜 Licença
[MIT](./LICENSE)

---

# 🌐 n8n Host Website Node (English Version)

An **n8n node** that lets you **host websites directly from `.zip` files** in secure **Docker containers**.  
Perfect for quickly deploying static projects without relying on external hosting.

---

## ⚠️ Prerequisites
- **Docker** must be installed and running on the same machine as your **n8n** instance.

---

## 📦 Installation
1. In your **n8n** instance, go to:  
   `Settings > Community Nodes`
2. Click **Install a community node**  
3. Search for **`n8n-nodes-host-website`** and click **Install**

---

## 🚀 How to Use
This node has two main operation modes:

### 🔹 Create a New Website
Upload a **web project (.zip)** and host it inside a new Docker container.

**Parameters:**
- **Binary Property Name** → The property containing the `.zip` file (usually `data`)  
- **Website Domain** → The domain/subdomain used to access the site (e.g., `my-project.com`)  
  > The container name will be based on this domain.

**Performance Limits:**
- **CPU (Cores):** set CPU limit (e.g., `0.5` for half a core)  
- **Memory (RAM):** set RAM limit (e.g., `512m`)

📘 Includes a **DNS setup tutorial** to help you point your domain to the n8n server.

---

### 🔹 Manage Existing Websites
List and remove previously hosted websites.

**Operations:**
- **List All Websites** → lists all created containers (suffix `-hospedagem`)  
  Includes: `ID`, `name`, `status`, `image`  
- **Delete a Website** → permanently stop and remove a container.  
  > Requires the **Container ID**, obtained via listing.

---

## 📜 License
[MIT](./LICENSE)

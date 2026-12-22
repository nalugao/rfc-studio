import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { ThemeSelect } from '../components/ThemeSelect.jsx'

const REPO = 'https://github.com/nalugao/rfc-studio'
const FILE = (p) => `${REPO}/blob/main/${p}`

const NAV = [
  ['Usar', [
    ['comecar', 'Começando'],
    ['contexto', 'Contexto'],
    ['banco', 'Banco de dados'],
    ['chaves', 'Chaves e relacionamentos'],
    ['codigo', 'Gerar código'],
    ['endpoints', 'Endpoints'],
    ['fluxos', 'Fluxos'],
    ['erros', 'Erros'],
    ['documento', 'Documento RFC'],
    ['compartilhar', 'Compartilhar e histórico'],
    ['claude', 'Usar pelo Claude'],
    ['atalhos', 'Atalhos e dicas'],
  ]],
  ['Contribuir', [
    ['arquitetura', 'Arquitetura'],
    ['rodar', 'Rodar localmente'],
    ['padroes', 'Padrões do projeto'],
    ['gerador', 'Criar um gerador'],
    ['api', 'API'],
  ]],
  ['Hospedar', [
    ['deploy', 'Publicar'],
    ['variaveis', 'Variáveis de ambiente'],
    ['operar', 'Depois de publicar'],
  ]],
]

const Shot = ({ src, alt }) => (
  <figure className="dshot">
    <img src={`/img/docs/${src}.webp`} alt={alt} loading="lazy" width="1440" height="860" />
    <figcaption>{alt}</figcaption>
  </figure>
)
const Code = ({ children }) => <pre className="dcode"><code>{children}</code></pre>
const K = ({ children }) => <kbd>{children}</kbd>

/** Documentação pública do RFC Studio: uso, contribuição e hospedagem. */
export function DocsPage() {
  const { status } = useAuth()
  const [active, setActive] = useState('comecar')
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    document.title = 'Documentação — RFC Studio'
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (vis[0]) setActive(vis[0].target.id)
      },
      { rootMargin: '-80px 0px -65% 0px' },
    )
    document.querySelectorAll('.dsec').forEach((s) => obs.observe(s))
    return () => obs.disconnect()
  }, [])

  return (
    <div className="docs">
      <header className="top">
        <Link to="/" className="brand">RFC <b>Studio</b></Link>
        <span className="st">Documentação</span>
        <button type="button" className="sbtn only-m" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>Seções</button>
        <Link className="btn sm dhome" to="/">{status === 'authenticated' ? 'Voltar ao app' : 'Abrir o app'}</Link>
        <ThemeSelect />
      </header>

      <div className="dwrap">
        <nav className={'dnav' + (menu ? ' open' : '')} aria-label="Seções da documentação">
          {NAV.map(([group, items]) => (
            <div key={group}>
              <p className="dgroup">{group}</p>
              <ul>
                {items.map(([id, label]) => (
                  <li key={id}><a href={'#' + id} className={active === id ? 'on' : ''} aria-current={active === id ? 'true' : undefined} onClick={() => setMenu(false)}>{label}</a></li>
                ))}
              </ul>
            </div>
          ))}
          <p className="dgroup">Links</p>
          <ul>
            <li><a href={REPO}>Código no GitHub</a></li>
            <li><a href={`${REPO}/issues`}>Relatar um problema</a></li>
          </ul>
        </nav>

        <main className="dmain">
          <header className="dhero">
            <h1>Documentação do RFC Studio</h1>
            <p className="lead">O RFC Studio ajuda a planejar um sistema antes de escrever código. Cada projeto segue a lógica de uma RFC: entender o problema, desenhar a solução e detalhar banco, rotas, fluxos e erros. No fim, o documento se monta sozinho e o começo do código também.</p>
            <p>Esta página tem três partes: <a href="#comecar">usar a ferramenta</a>, <a href="#arquitetura">contribuir com o código</a> e <a href="#deploy">hospedar a sua própria instalação</a>.</p>
          </header>

          {/* ---------------- USAR ---------------- */}
          <section className="dsec" id="comecar">
            <p className="dkick">Usar</p>
            <h2>Começando</h2>
            <h3>O que é uma RFC</h3>
            <p>RFC (<i>Request for Comments</i>) é um documento curto que descreve uma mudança antes de ela ser feita: qual problema existe, o que o sistema precisa garantir, como a solução funciona e o que fica de fora. Times usam para alinhar decisões e receber críticas cedo, quando mudar de ideia ainda é barato.</p>
            <p>No RFC Studio você preenche a RFC por partes, em abas. Cada aba vira uma seção do documento final, e a ferramenta aponta o que ainda falta.</p>
            <h3>Conta e projetos</h3>
            <ol>
              <li><b>Crie uma conta</b> com nome, e-mail e senha. Os projetos ficam salvos no servidor, ligados à sua conta.</li>
              <li><b>Organize em pastas</b> pelo botão <b>+ Pasta</b> na lateral: por curso, cliente ou time. Um projeto pode ficar sem pasta.</li>
              <li><b>Crie um projeto</b> em <b>+ Projeto</b>, de três jeitos: <b>Em branco</b>; a partir do <b>Modelo</b> (uma RFC completa de uma API de reserva de salas, boa para ver como tudo se encaixa); ou <b>Importar JSON</b> de um projeto exportado.</li>
            </ol>
            <Shot src="novo" alt="Novo projeto: em branco, a partir do modelo ou importando um JSON" />
            <h3>Salvamento</h3>
            <p>Tudo salva sozinho menos de um segundo depois de cada mudança. O canto superior direito mostra o estado: <i>Alterações não salvas</i>, <i>Salvando</i> e <i>Tudo salvo</i>.</p>
            <p>Se o mesmo projeto estiver aberto em duas abas e as duas mudarem, a segunda a gravar recebe um aviso de conflito. Ela pode carregar a versão salva ou manter a sua e gravar por cima. Nada é sobrescrito sem você decidir.</p>
            <p>No topo do projeto ficam <b>Histórico</b>, <b>Compartilhar</b>, <b>Duplicar</b>, <b>Exportar JSON</b> (uma cópia do projeto inteiro, que dá para importar depois) e <b>Excluir</b>.</p>
          </section>

          <section className="dsec" id="contexto">
            <h2>Contexto</h2>
            <p>O porquê antes do como. A aba tem as partes que abrem a RFC:</p>
            <ul>
              <li><b>Cabeçalho</b>: time, data, versão, status (Rascunho, Em revisão, Aprovado, Implementado) e <b>Stack</b>. A stack é opcional; ela aparece no documento e define o que a aba Código oferece.</li>
              <li><b>Entendendo o problema</b>: quem usa o sistema, o que ele faz, quem chama e de onde vêm os dados.</li>
              <li><b>Garantias</b>: o que o serviço não pode deixar de cumprir e o que acontece no mundo real se falhar.</li>
              <li><b>Fora do escopo</b>: o que esta entrega não faz, um item por linha.</li>
              <li><b>Solução macro</b> e <b>alternativas descartadas</b>: a ideia geral e o que você considerou e não seguiu (evita refazer a mesma discussão depois).</li>
              <li><b>Principal desafio</b>: o ponto mais difícil do desenho, por que é difícil e como a solução resolve.</li>
            </ul>
            <Shot src="contexto" alt="Aba Contexto, com cabeçalho, problema e garantias" />
          </section>

          <section className="dsec" id="banco">
            <h2>Banco de dados</h2>
            <p>Um canvas para desenhar as tabelas. À direita ficam as abas <b>Tabela</b> (detalhes da selecionada), <b>SQL</b>, <b>Código</b> e <b>Importar</b>.</p>
            <Shot src="banco" alt="Canvas do banco de dados com tabelas, relacionamentos e o painel da tabela" />
            <h3>Tabelas e colunas</h3>
            <ul>
              <li><b>+ Tabela</b> cria uma tabela com <code>id</code>. Arraste pelo cabeçalho escuro para mover.</li>
              <li>Clique no <b>nome</b> ou no <b>tipo</b> de uma coluna para editar ali mesmo. <K>Enter</K> confirma, <K>Tab</K> pula para o próximo campo e <K>Esc</K> cancela.</li>
              <li>Passe o mouse no card e use o <b>+</b> embaixo dele para adicionar uma coluna.</li>
              <li>Os botões <b>PK</b>, <b>NN</b> (NOT NULL) e <b>UQ</b> (UNIQUE) de cada linha ligam e desligam na hora. Ligar PK liga NN junto. Um <b>?</b> depois do nome indica que a coluna aceita NULL.</li>
              <li>Arraste a alça <b>⋮⋮</b>, à esquerda da linha, para mudar a ordem das colunas.</li>
              <li><b>Largura da tabela</b>: arraste a borda direita do cabeçalho do card (aparece uma barrinha rosa) ou use o controle <i>Largura no canvas</i> no painel. Duplo clique na barrinha, ou <b>Ajustar ao conteúdo</b>, deixa a largura certa para o maior nome. Se a tabela crescer por cima de outra, as tabelas à direita abrem espaço.</li>
              <li><b>Duplicar</b>: selecione a tabela e use o botão <b>Duplicar</b>, ao lado de Organizar (ou <K>Ctrl</K>+<K>D</K>), cria <code>nome_copia</code> ao lado, com as colunas, chaves e largura. As FKs que apontam para outras tabelas vêm junto; renomeie o que precisar.</li>
              <li>No painel <b>Tabela</b> ficam todas as opções: DEFAULT, AUTO INCREMENT, nota da coluna, duplicar e excluir a tabela. O painel também mostra as rotas que usam a tabela (<i>Usada por</i>).</li>
            </ul>
            <h3>Espaço na tela</h3>
            <p>Arraste a borda esquerda do painel da direita (Tabela, SQL, Código, Importar) para deixá-lo mais largo ou mais estreito; duplo clique volta ao padrão. O botão no canto superior esquerdo, ao lado do nome RFC Studio, recolhe a lateral das pastas para sobrar mais espaço para o canvas. As duas escolhas ficam salvas neste navegador.</p>
            <h3>Zoom e organização</h3>
            <p>Use <b>−</b>, <b>+</b> e <b>Ajustar</b> (mostra todas as tabelas), ou <K>Ctrl</K> + roda do mouse. <b>Organizar</b> distribui as tabelas numa grade; se não gostar, <K>Ctrl</K>+<K>Z</K> desfaz.</p>
            <h3>SQL, Mermaid e importação</h3>
            <ul>
              <li>A aba <b>SQL</b> gera o <code>CREATE TABLE</code> em PostgreSQL, MySQL ou SQLite, com chaves, FKs, UNIQUE e índices. A opção <i>Índices nas FKs</i> cria um índice para cada chave estrangeira.</li>
              <li>A aba <b>Importar</b> lê um script com <code>CREATE TABLE</code> (e <code>CREATE INDEX</code>) e substitui as tabelas do projeto. Dá para desfazer.</li>
              <li><b>Copiar Mermaid</b> gera o diagrama ER em texto, que o GitHub desenha dentro de um bloco <code>```mermaid</code>.</li>
            </ul>
          </section>

          <section className="dsec" id="chaves">
            <h2>Chaves e relacionamentos</h2>
            <h3>Criar um relacionamento</h3>
            <p>Passe o mouse numa coluna e arraste o <b className="pink">●</b> da direita até outra tabela (ou até uma coluna dela). Também dá para usar <b>+ Relação</b>. Abre uma janela para escolher o tipo:</p>
            <ul>
              <li><b>1 : N</b> e <b>N : 1</b>: a FK fica na tabela do lado “muitos”.</li>
              <li><b>1 : 1</b>: a FK é única.</li>
              <li><b>N : N</b>: cria uma tabela intermediária com uma FK para cada lado e chave primária composta.</li>
            </ul>
            <p>Na mesma janela você define se é <b>obrigatório</b> (NOT NULL) e o que acontece <b>ao apagar</b> o registro pai (NO ACTION, RESTRICT, CASCADE ou SET NULL). A prévia mostra o que vai ser criado. Para editar ou remover depois, clique no rótulo da linha (<b>1:N</b>, <b>1:1</b>) ou use o ✎ no painel da tabela.</p>
            <Shot src="relacao" alt="Janela de relacionamento com tipo, obrigatoriedade e ON DELETE" />
            <h3>Chaves compostas</h3>
            <ul>
              <li><b>PK composta</b>: marque PK em mais de uma coluna. O card ganha um contorno rosa em volta delas e o cabeçalho avisa “PK composta”.</li>
              <li><b>FK para uma PK composta</b>: ao relacionar com uma tabela assim, a janela mostra <i>Colunas da chave</i>, um par pai → filha para cada parte. Os nomes vêm sugeridos; digite o nome de uma coluna que já existe para reaproveitá-la. No canvas, a FK composta é uma linha só, com o rótulo <b>1:N·2</b>.</li>
              <li><b>FK incompleta</b>: se uma FK apontar só para parte de uma chave composta, aparece um aviso em cima do canvas com o botão <b>Corrigir</b>, que cria as colunas que faltam.</li>
            </ul>
            <h3>Regras dos dados (CHECK)</h3>
            <ul>
              <li><b>Valores permitidos</b>: no painel da tabela, cada coluna tem o campo <i>Valores permitidos</i>. Escreva separado por vírgula (ex.: <code>UNIDENTIFIED, IDENTIFIED</code>) e o SQL ganha <code>CHECK (coluna IN (...))</code>. No código Spring, a coluna vira um <code>enum</code> Java. Se o DEFAULT não estiver na lista, aparece uma pendência.</li>
              <li><b>Regras entre colunas</b>: em <b>Regras (CHECK)</b>, no painel, use <b>+ Regra CHECK</b> e escreva a condição em SQL, por exemplo <code>name IS NOT NULL OR description IS NOT NULL</code> (precisa ter pelo menos um dos dois).</li>
              <li>As duas aparecem no Documento, em <i>Regras dos dados</i>, e a importação de SQL lê os <code>CHECK</code> (inclusive no formato do <code>pg_dump</code>). No MySQL, CHECK só é aplicado a partir da versão 8.0.16.</li>
            </ul>
            <h3>UNIQUE e índices de várias colunas</h3>
            <p>No painel da tabela, em <b>Chaves e índices</b>, use <b>+ UNIQUE ou índice</b>: escolha o tipo, adicione as colunas na ordem certa (as setas mudam a ordem; índices aceitam <b>DESC</b>) e, se quiser, dê um nome. Um UNIQUE de várias colunas aparece no card como grupo com a etiqueta <b>UQ 2</b>. O botão UQ da linha continua valendo para “esta coluna sozinha é única”.</p>
          </section>

          <section className="dsec" id="codigo">
            <h2>Gerar código</h2>
            <p>Na aba <b>Código</b>, no painel do Banco de dados:</p>
            <ul>
              <li><b>Migração Flyway</b>: baixa o SQL do projeto como <code>V1__init.sql</code>, no dialeto escolhido na aba SQL. Serve para qualquer linguagem que use Flyway.</li>
              <li><b>Spring Boot (JPA)</b>: escolha o pacote base e, se quiser, Lombok, e baixe um <b>.zip</b> com uma <code>@Entity</code> por tabela, um <code>JpaRepository</code> por entidade, a migração e um LEIA-ME com as dependências. Clique num arquivo da lista para ver e copiar.</li>
            </ul>
            <Shot src="codigo" alt="Aba Código com a migração Flyway e o gerador de Spring Boot" />
            <p>Algumas decisões do gerador, para você saber o que esperar:</p>
            <ul>
              <li>PK composta vira <code>@EmbeddedId</code> com uma classe <code>XxxId</code>; FK composta vira <code>@JoinColumns</code>.</li>
              <li>As relações ficam só do lado da FK (<code>@ManyToOne</code> ou <code>@OneToOne</code>, LAZY). Adicione <code>@OneToMany</code> onde precisar.</li>
              <li>Quando a FK faz parte da chave primária, a relação fica só de leitura e você grava pelo id.</li>
              <li>Com <code>spring.jpa.hibernate.ddl-auto=validate</code>, o Hibernate confere ao subir se as entidades batem com a migração.</li>
            </ul>
            <p>É um ponto de partida gerado uma vez: se você editar o código depois, nada volta para a RFC. Por enquanto só há gerador para Spring Boot; veja <a href="#gerador">como criar um para outra stack</a>.</p>
          </section>

          <section className="dsec" id="endpoints">
            <h2>Endpoints</h2>
            <p>Uma lista de rotas. Clique numa rota para abrir e editar:</p>
            <ul>
              <li><b>Método</b>, <b>caminho</b> (use <code>{'{key}'}</code> ou <code>:key</code> para parâmetros) e <b>autenticação</b> (exige token ou aberta).</li>
              <li><b>Responsabilidade</b>: o que a rota faz e o que ela nunca deixa acontecer.</li>
              <li><b>Entrada</b>: só os campos que importam para entender a rota.</li>
              <li><b>Tabelas</b>: clique em cada tabela para alternar entre não usa, <b>lê</b>, <b>grava</b> e <b>lê e grava</b>. Isso aparece no documento e no painel da tabela.</li>
              <li><b>Saídas</b>: cada status possível, com o erro do catálogo e quando acontece. Escolha <i>+ Criar novo erro no catálogo</i> para cadastrar um código sem sair da rota.</li>
            </ul>
            <p>Em <b>Autenticação e regras gerais</b> vai o que vale para todas as rotas. Um código de erro citado ali conta como usado.</p>
            <Shot src="endpoints" alt="Rota aberta com tabelas lidas e gravadas e as saídas ligadas ao catálogo de erros" />
            <p><b>Baixar OpenAPI</b> gera um arquivo OpenAPI 3 com as rotas, os parâmetros, a segurança Bearer e os erros do catálogo como exemplos, no formato de erro do projeto. Os corpos de entrada e de sucesso saem como <code>object</code> genérico, para você detalhar. Com esse arquivo, ferramentas como o openapi-generator criam o código de rotas em várias linguagens.</p>
          </section>

          <section className="dsec" id="fluxos">
            <h2>Fluxos</h2>
            <p>Diagramas de sequência: quem chama quem e em que ordem, no caminho feliz e nas falhas. Cada fluxo tem um nome, um tipo (caminho feliz, falha ou alternativo) e pode ser ligado a um endpoint. Em Endpoints, <b>+ Fluxo desta rota</b> já cria um ligado.</p>
            <ul>
              <li><b>Participantes</b>: quem aparece no diagrama (cliente, API, banco, serviços externos).</li>
              <li><b>Passos</b>: chamada, resposta, interno, nota e blocos <i>opt</i>/<i>alt</i> com <i>senão</i> e <i>fim do bloco</i>, para condições.</li>
              <li><b>Explicação passo a passo</b>: o texto que acompanha o diagrama no documento.</li>
            </ul>
            <p>O diagrama se desenha enquanto você edita. <b>Copiar Mermaid</b> leva o diagrama para um README ou para outra ferramenta.</p>
            <Shot src="fluxos" alt="Editor de fluxo com participantes, passos e o diagrama de sequência" />
          </section>

          <section className="dsec" id="erros">
            <h2>Erros</h2>
            <p>O catálogo de erros do serviço: código, status HTTP, mensagem e quando acontece. O <b>prefixo</b> define o começo dos códigos, e <b>+ Erro</b> já sugere o próximo número livre. A coluna <i>Usado em</i> mostra quais rotas devolvem cada erro; os que nenhuma rota usa aparecem nas pendências.</p>
            <p>Em <b>Formato da resposta de erro</b> vai o corpo que a API devolve em qualquer erro. Ele entra no documento e é usado nos exemplos do OpenAPI.</p>
            <Shot src="erros" alt="Catálogo de erros com códigos, status e rotas que usam cada um" />
          </section>

          <section className="dsec" id="documento">
            <h2>Documento RFC</h2>
            <p>A RFC completa, montada a partir das abas, mais a lista de <b>pendências antes do código</b>. Cada pendência leva à aba onde se resolve: problema sem descrição, rota sem saída de sucesso, erro sem uso, tabela sem rota, FK incompleta e outras. O número em vermelho na aba mostra quantas faltam.</p>
            <Shot src="documento" alt="Documento RFC com as pendências e os botões de exportação" />
            <p>Exportações:</p>
            <ul>
              <li><b>Baixar PDF</b>: abre a janela de impressão do navegador; escolha <i>Salvar como PDF</i>. O layout é próprio para A4, com texto selecionável e diagramas nítidos.</li>
              <li><b>Copiar Markdown</b> e <b>Baixar .md</b>: o documento em Markdown, com os diagramas em Mermaid (o GitHub desenha).</li>
              <li><b>Copiar SQL</b> e <b>Baixar OpenAPI</b>.</li>
            </ul>
          </section>

          <section className="dsec" id="compartilhar">
            <h2>Compartilhar e histórico</h2>
            <h3>Link só leitura</h3>
            <p>Em <b>Compartilhar</b>, crie um link para mandar a RFC a um mentor ou ao time. Quem abre vê o documento sem precisar de conta e sem poder editar, sempre na versão salva mais recente, e pode baixar o PDF ou o .md.</p>
            <p><b>Desligar link</b> invalida o endereço na hora; se ligar de novo, sai um link diferente. A página compartilhada não aparece em buscadores.</p>
            <Shot src="compartilhar" alt="Janela de compartilhar com o link só leitura" />
            <h3>Histórico de versões</h3>
            <ul>
              <li><b>Automáticas</b>: quando você volta a editar depois de um tempo (10 minutos por padrão), o app guarda o estado de antes. Uma sessão de edição gera uma versão, não uma por gravação. Ficam as 50 mais recentes.</li>
              <li><b>Nomeadas</b>: salve uma versão com nome para marcar um momento, como “enviada para revisão”. Essas não são apagadas.</li>
              <li><b>Ver</b> abre a versão como documento; <b>Restaurar</b> troca o projeto por ela. Antes, o estado atual vira a versão <i>Antes de restaurar</i>, então dá para voltar.</li>
            </ul>
            <Shot src="historico" alt="Histórico de versões com uma versão nomeada e uma automática" />
          </section>

          <section className="dsec" id="claude">
            <h2>Usar pelo Claude</h2>
            <p>Com o servidor MCP do RFC Studio, o Claude Code (no terminal) lê e edita seus projetos. Você pede em português e ele monta tudo aqui:</p>
            <ul>
              <li>“Crie no RFC Studio a RFC de um sistema de biblioteca, com empréstimo e devolução de livros.”</li>
              <li>“Revise a RFC de reservas e me diga o que está faltando.”</li>
              <li>“Adicione uma tabela de multas ligada ao empréstimo e uma rota para pagar a multa.”</li>
              <li>“Gere a migração SQL do projeto Biblioteca e salve em src/main/resources/db/migration.”</li>
            </ul>
            <h3>Conectar</h3>
            <ol>
              <li>No rodapé da lateral, abra <b>Conectar ao Claude</b> e crie um <b>token de acesso</b>. Copie na hora: ele não aparece de novo.</li>
              <li>Baixe o servidor MCP (uma vez só, precisa de Node 20 ou mais novo):</li>
            </ol>
            <Code>{`git clone ${REPO}.git ~/rfc-studio
cd ~/rfc-studio/mcp && npm install`}</Code>
            <ol start="3">
              <li>Adicione ao Claude Code. A tela <b>Conectar ao Claude</b> monta o comando com o endereço e o token certos:</li>
            </ol>
            <Code>{`claude mcp add rfc-studio -s user -e RFC_STUDIO_URL=<endereço do RFC Studio> -e RFC_STUDIO_TOKEN=rfcs_… -- node ~/rfc-studio/mcp/server.js`}</Code>
            <p>Confira com <code>claude mcp list</code>.</p>
            <h3>O que o Claude pode e não pode</h3>
            <ul>
              <li>Pode listar e abrir projetos, criar projetos e editar contexto, tabelas, relações (inclusive chaves compostas), UNIQUE e índices, erros, endpoints e fluxos. Também vê as pendências, exporta SQL, OpenAPI, Markdown e Mermaid e salva versões no histórico.</li>
              <li>Não pode excluir projetos, criar links públicos nem mexer em tokens: isso fica só com o login no navegador, e o servidor recusa mesmo que alguém tente usar o token direto na API.</li>
              <li>Toda edição salva na hora e entra no histórico de versões, então dá para voltar. Antes de uma mudança grande, peça para o Claude <i>salvar uma versão</i>.</li>
              <li>Se o projeto estiver aberto no navegador, ele se atualiza sozinho quando você volta para a aba (se você não tiver mudanças sem salvar).</li>
            </ul>
            <p>Em <b>Conectar ao Claude</b> você vê quando cada token foi usado pela última vez e pode apagar qualquer um: ele para de funcionar na hora.</p>
          </section>

          <section className="dsec" id="atalhos">
            <h2>Atalhos e dicas</h2>
            <table className="dtable">
              <tbody>
                <tr><td><K>Ctrl</K>+<K>Z</K> (<K>⌘</K>+<K>Z</K> no Mac)</td><td>Desfaz a última mudança do projeto (fora de campos de texto).</td></tr>
                <tr><td><K>Ctrl</K> + roda do mouse</td><td>Zoom no canvas do banco.</td></tr>
                <tr><td><K>Ctrl</K>+<K>D</K> (<K>⌘</K>+<K>D</K> no Mac)</td><td>Duplica a tabela selecionada no canvas.</td></tr>
                <tr><td><K>Delete</K> ou <K>Backspace</K></td><td>Exclui a tabela selecionada no canvas (dá para desfazer).</td></tr>
                <tr><td><K>Esc</K></td><td>Tira a seleção da tabela, cancela uma edição no card ou fecha uma janela.</td></tr>
                <tr><td><K>Enter</K> / <K>Tab</K></td><td>No card: confirma o nome e passa para o tipo / para o próximo campo.</td></tr>
              </tbody>
            </table>
            <ul>
              <li>O tema (Sistema, Claro ou Escuro) fica no seletor do topo e vale para este navegador.</li>
              <li>Comece pelo <b>Modelo</b> se for a primeira vez: ele mostra uma RFC preenchida de ponta a ponta.</li>
              <li>Não precisa preencher na ordem das abas. As pendências do Documento dizem o que falta.</li>
            </ul>
          </section>

          {/* ---------------- CONTRIBUIR ---------------- */}
          <section className="dsec" id="arquitetura">
            <p className="dkick">Contribuir</p>
            <h2>Arquitetura</h2>
            <p>O RFC Studio é <a href={REPO}>código aberto</a> (licença MIT). Toda ajuda é bem-vinda: relatar bugs, sugerir ideias, melhorar textos e documentação ou mandar código.</p>
            <ul>
              <li><b>Backend</b> (<code>backend/</code>): Java 21, Spring Boot 3.5, Spring Security com JWT (HS256), JPA/Hibernate, Flyway e PostgreSQL. Pacotes por funcionalidade: <code>auth</code>, <code>folder</code>, <code>project</code>, <code>share</code>, <code>template</code>.</li>
              <li><b>Frontend</b> (<code>frontend/</code>): React 19, React Router e CSS puro com variáveis (claro e escuro), sem biblioteca de componentes. As regras ficam em <code>src/lib/</code> como funções puras e testadas; os componentes só desenham e chamam <code>edit()</code>.</li>
              <li><b>Conteúdo em jsonb</b>: dono, pasta, nome e versão são colunas; o conteúdo da RFC é um documento JSON numa coluna <code>jsonb</code>. O motivo está no <a href={FILE('docs/adr/0001-conteudo-em-jsonb.md')}>ADR 0001</a>.</li>
              <li><b>Gravação com trava otimista</b>: cada gravação manda a versão lida; se outro lugar gravou antes, a API responde 409 e o editor oferece as duas saídas.</li>
              <li><b>Tabelas à parte</b>: o link compartilhado (<code>project_shares</code>) e o histórico (<code>project_versions</code>) ficam fora de <code>projects</code>, para não mexer na versão do projeto.</li>
              <li><b>Em produção</b>, um único container: o Spring Boot serve a API e o build do React.</li>
            </ul>
            <Code>{`frontend/src/
  lib/          regras puras: schema.js (SQL, relações, chaves), sequence.js, checks.js,
                markdown.js, usage.js, gen/ (openapi.js, spring.js), zip.js
  project/      abas do projeto; db/ tem o canvas, o painel da tabela e o de código
  pages/        entrada, início, página pública (/r/…), Conectar ao Claude e esta documentação (/docs)
mcp/            servidor MCP (Node): ops.js (operações por nome), tools.js (ferramentas), api.js
backend/src/main/
  java/…/       auth, folder, project (+ versões), share, token, template, error, security
  resources/    application.yml, db/migration (Flyway), rfc-templates (o modelo)`}</Code>
            <p>A própria RFC do RFC Studio, feita no formato que ele ensina, está em <a href={FILE('docs/rfc.md')}>docs/rfc.md</a>.</p>
          </section>

          <section className="dsec" id="rodar">
            <h2>Rodar localmente</h2>
            <p>Requisitos: Java 21, Maven 3.9+, Node 22+ e Docker (só para o PostgreSQL).</p>
            <Code>{`docker compose up db            # PostgreSQL em localhost:5432 (cria também o banco de testes)

cd backend
mvn spring-boot:run             # API em http://localhost:8080

cd frontend                     # em outro terminal
npm install
npm run dev                     # app em http://localhost:5173 (o Vite repassa /api para a 8080)`}</Code>
            <h3>Testes</h3>
            <Code>{`cd backend && mvn test          # integração com PostgreSQL de verdade (o jsonb não existe no H2)
cd frontend && npm test         # regras puras: SQL, relações, chaves, geradores, pendências, Markdown
cd mcp && npm install && npm test   # servidor MCP: operações e ferramentas por um cliente MCP`}</Code>
            <p>O CI roda os testes do backend (com um PostgreSQL), os do frontend e o build da imagem Docker em cada pull request.</p>
          </section>

          <section className="dsec" id="padroes">
            <h2>Padrões do projeto</h2>
            <ul>
              <li><b>Antes de uma mudança grande</b>, abra uma <a href={`${REPO}/issues`}>issue</a> descrevendo a ideia, de preferência no formato do próprio RFC Studio: problema, solução macro e o que muda nas rotas, no banco e nos erros.</li>
              <li><b>Erros de regra de negócio</b> usam <code>ApiException</code> com um código de <code>ApiErrorCode</code> (<code>RS000001</code>…), no formato <code>{'{ "code", "message" }'}</code>. Um código novo entra também no catálogo de <code>docs/rfc.md</code>.</li>
              <li><b>Mudança de banco</b> é sempre uma migração Flyway nova (<code>V4__…sql</code>). Nunca edite uma migração que já existe.</li>
              <li><b>Regra nova no frontend</b> vai em <code>src/lib/</code> como função pura, com teste.</li>
              <li><b>Textos da interface</b> em português do Brasil, frases curtas.</li>
              <li><b>Commits</b> no estilo Conventional Commits: <code>feat:</code>, <code>fix:</code>, <code>docs:</code>, <code>test:</code>, <code>refactor:</code>, <code>chore:</code>.</li>
            </ul>
            <p>Detalhes em <a href={FILE('CONTRIBUTING.md')}>CONTRIBUTING.md</a>. Falhas de segurança: siga o <a href={FILE('SECURITY.md')}>SECURITY.md</a> em vez de abrir uma issue pública.</p>
          </section>

          <section className="dsec" id="gerador">
            <h2>Criar um gerador para outra stack</h2>
            <p>Hoje há gerador de código para Spring Boot. Para adicionar outra stack (por exemplo, SQLAlchemy + Alembic para Python, ou Prisma para Node):</p>
            <ol>
              <li>Crie <code>frontend/src/lib/gen/&lt;stack&gt;.js</code> com uma função pura que recebe o schema e opções e devolve a lista de arquivos: <code>{'genX(schema, opts) → [{ path, text }]'}</code>. Use <code>relations()</code>, <code>pkCols()</code>, <code>parentKey()</code> e <code>keyName()</code> de <code>schema.js</code>: eles já resolvem FKs e chaves compostas.</li>
              <li>Escreva testes em <code>lib/gen/gen.test.js</code>, incluindo um caso com PK e FK compostas.</li>
              <li>Em <code>project/db/CodePane.jsx</code>, adicione uma seção para a stack, mostrada em destaque quando o campo Stack do projeto for o dela. O .zip usa <code>makeZip()</code> de <code>lib/zip.js</code>.</li>
              <li>Confira que o código gerado funciona de verdade contra a migração. O gerador de Spring foi validado assim: subindo uma aplicação com <code>ddl-auto=validate</code> contra o <code>V1__init.sql</code> gerado, com palavras reservadas, chaves compostas, JSONB e UUID.</li>
            </ol>
          </section>

          <section className="dsec" id="api">
            <h2>API</h2>
            <p>A API é REST com JSON. Mande no cabeçalho <code>Authorization: Bearer &lt;token&gt;</code> o token do login (<code>POST /api/auth/login</code>) ou um token de acesso pessoal (<code>rfcs_…</code>), criado em <b>Conectar ao Claude</b>. Com o token pessoal, excluir projeto, criar link público e gerenciar tokens respondem 403 <code>RS000006</code>. Rotas principais:</p>
            <table className="dtable">
              <tbody>
                <tr><td><code>POST /api/auth/register</code>, <code>/login</code></td><td>Cadastro e login.</td></tr>
                <tr><td><code>GET|POST /api/folders</code></td><td>Pastas.</td></tr>
                <tr><td><code>GET|POST /api/projects</code>, <code>GET|PUT|DELETE /api/projects/{'{id}'}</code></td><td>Projetos. O PUT manda a versão lida; versão velha recebe 409 <code>RS000202</code>.</td></tr>
                <tr><td><code>/api/projects/{'{id}'}/versions</code></td><td>Histórico: listar, ver, salvar nomeada e restaurar.</td></tr>
                <tr><td><code>/api/projects/{'{id}'}/share</code></td><td>Ligar, ver e desligar o link só leitura.</td></tr>
                <tr><td><code>GET /api/public/projects/{'{token}'}</code></td><td>RFC compartilhada, sem login.</td></tr>
                <tr><td><code>GET|POST|DELETE /api/tokens</code></td><td>Tokens de acesso pessoais (só com o login do navegador).</td></tr>
                <tr><td><code>GET /api/templates</code>, <code>/api/config</code></td><td>Modelos disponíveis e configuração pública.</td></tr>
              </tbody>
            </table>
            <p>A lista completa, com entradas, saídas e o catálogo de erros, está em <a href={FILE('docs/rfc.md')}>docs/rfc.md</a>.</p>
          </section>

          {/* ---------------- HOSPEDAR ---------------- */}
          <section className="dsec" id="deploy">
            <p className="dkick">Hospedar</p>
            <h2>Publicar a sua instalação</h2>
            <p>O app é um único container Docker (API + frontend) que precisa de um PostgreSQL. As tabelas são criadas sozinhas pelo Flyway na primeira subida.</p>
            <h3>Num servidor seu, com Docker Compose</h3>
            <Code>{`git clone ${REPO}.git && cd rfc-studio
cp .env.example .env            # defina APP_JWT_SECRET (gere com: openssl rand -base64 48)
docker compose up -d            # sobe o app e o PostgreSQL`}</Code>
            <p>Coloque um proxy com HTTPS na frente (Caddy ou Nginx).</p>
            <h3>De graça, com Render + Neon</h3>
            <ol>
              <li>Crie o banco no <b>Neon</b> e monte a URL no formato JDBC: <code>jdbc:postgresql://SEU-HOST.neon.tech/neondb?sslmode=require</code>.</li>
              <li>No <b>Render</b>, use <b>New → Blueprint</b> com o repositório: o <code>render.yaml</code> cria o serviço e gera o <code>APP_JWT_SECRET</code>.</li>
              <li>Preencha <code>DATABASE_URL</code>, <code>DATABASE_USERNAME</code> e <code>DATABASE_PASSWORD</code>.</li>
            </ol>
            <p>No plano gratuito do Render, o serviço dorme depois de um tempo sem acesso e a primeira visita seguinte demora cerca de um minuto; nada se perde. Planos e limites mudam, então confira as páginas de preço. O passo a passo completo está em <a href={FILE('docs/deploy.md')}>docs/deploy.md</a>. Qualquer serviço que rode um container e tenha PostgreSQL também serve.</p>
          </section>

          <section className="dsec" id="variaveis">
            <h2>Variáveis de ambiente</h2>
            <table className="dtable">
              <thead><tr><th>Variável</th><th>Para quê</th><th>Padrão</th></tr></thead>
              <tbody>
                <tr><td><code>DATABASE_URL</code></td><td>URL JDBC do PostgreSQL</td><td><code>jdbc:postgresql://localhost:5432/rfcstudio</code></td></tr>
                <tr><td><code>DATABASE_USERNAME</code> / <code>DATABASE_PASSWORD</code></td><td>Credenciais do banco</td><td><code>rfcstudio</code> / <code>rfcstudio</code></td></tr>
                <tr><td><code>APP_JWT_SECRET</code></td><td>Segredo dos tokens de login (mínimo de 32 caracteres)</td><td>valor de desenvolvimento: <b>troque em produção</b></td></tr>
                <tr><td><code>APP_JWT_TTL</code></td><td>Validade do login</td><td><code>7d</code></td></tr>
                <tr><td><code>APP_REGISTRATION_ENABLED</code></td><td>Permite criar contas novas</td><td><code>true</code></td></tr>
                <tr><td><code>APP_MAX_PROJECT_BYTES</code></td><td>Tamanho máximo de um projeto</td><td><code>2000000</code></td></tr>
                <tr><td><code>APP_VERSION_INTERVAL</code></td><td>Intervalo mínimo entre versões automáticas do histórico</td><td><code>10m</code></td></tr>
                <tr><td><code>APP_CORS_ORIGINS</code></td><td>Origens extras liberadas no CORS (só para desenvolvimento com o frontend em outro endereço)</td><td>vazio</td></tr>
                <tr><td><code>PORT</code></td><td>Porta HTTP</td><td><code>8080</code></td></tr>
              </tbody>
            </table>
          </section>

          <section className="dsec" id="operar">
            <h2>Depois de publicar</h2>
            <ul>
              <li><b>Só você vai usar?</b> Crie sua conta e depois mude <code>APP_REGISTRATION_ENABLED</code> para <code>false</code>: ninguém mais consegue se cadastrar.</li>
              <li><b>Segredo dos tokens</b>: se trocar <code>APP_JWT_SECRET</code>, todo mundo precisa entrar de novo.</li>
              <li><b>Backup</b>: use <code>pg_dump</code> com a URL do banco. Cada pessoa também pode exportar o JSON de qualquer projeto.</li>
              <li><b>Espaço no banco</b>: cada versão do histórico é uma cópia inteira do conteúdo do projeto. Num projeto típico isso é pouco; numa instalação grande, é o que mais ocupa.</li>
              <li><b>Saúde do serviço</b>: <code>GET /actuator/health</code> responde sem login, útil para o monitor do provedor.</li>
            </ul>
          </section>

          <footer className="dfoot">
            <p>Encontrou algo errado ou faltando nesta página? <a href={`${REPO}/issues`}>Abra uma issue</a> ou mande um pull request: ela fica em <code>frontend/src/pages/DocsPage.jsx</code>.</p>
          </footer>
        </main>
      </div>
    </div>
  )
}

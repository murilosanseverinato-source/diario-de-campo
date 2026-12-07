# Diário de Campo

Aplicativo móvel em React Native com Expo para registrar observações com foto, posição e rumo. Os registros e as cópias das fotos ficam no armazenamento local do próprio aparelho; o app não usa servidor.

## Integrantes

- Murilo
- Yuri

## Tecnologias

- Expo e React Native
- Expo Router para navegação entre lista, novo registro e detalhe
- `expo-image-picker` para câmera e galeria
- `expo-location` para GPS e leitura ao vivo do rumo
- AsyncStorage para persistir a lista em JSON
- `expo-file-system` para copiar as imagens para a pasta de documentos do app

## Como executar

1. Instale Node.js e o aplicativo Expo Go no celular.
2. Abra a pasta `diario-de-campo` no terminal.
3. Execute `npm ci` para instalar as dependências do projeto.
4. Execute `npx expo start`.
5. Leia o QR code com o Expo Go. O computador e o celular precisam estar na mesma rede.

Use um celular físico para testar câmera, GPS e bússola. O sensor magnético normalmente não funciona no emulador. Para Android/iOS, o projeto também pode gerar os diretórios nativos com `npx expo prebuild` e então ser compilado com EAS ou ferramentas nativas.

O site publicado no Vercel é uma versão web complementar. Ela guarda as fotos e os registros no armazenamento local do navegador; o rumo da bússola depende dos sensores nativos e pode aparecer como indisponível no navegador.

## Uso

1. Toque em **Novo registro**.
2. Escolha **Câmera** ou **Galeria**. A foto aparece em uma prévia e pode ser refeita ou trocada.
3. A tela mostra o rumo e a direção indicados pelo sensor do aparelho.
4. Digite um título e toque em **Salvar registro**. A posição e o rumo são lidos naquele momento.
5. Toque em um cartão para abrir os detalhes. A posição pode ser aberta no mapa. A exclusão pede confirmação.

Se uma permissão for negada, o app explica para que precisa dela e oferece o atalho para as configurações. O GPS ou a bússola podem não fornecer dados; nesses casos, o registro guarda `null` para o dado indisponível e informa isso na tela. Cancelar a escolha da galeria mantém a tela aberta sem alterar a prévia.

## Arquivos e privacidade

As fotos selecionadas são copiadas para `documentDirectory/fotos/`, e os caminhos são salvos em `@diario-de-campo/registros-v1` junto com os dados. Fotos da galeria usam o GPS e o rumo do momento do salvamento. As permissões são solicitadas no contexto de uso. A lista não sai do aparelho.

## Entrega da atividade

- [Integrantes e link do GitHub](ENTREGA.md)
- [Relato curto](RELATO.md)
- [Roteiro para o vídeo de demonstração](VIDEO.md)

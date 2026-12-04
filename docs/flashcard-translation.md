# Tradução local de flashcards

No Electron, configure um vault e inicie o serviço opcional:

```sh
docker compose --profile translation up -d --build flashcard-translator
```

A primeira build baixa o modelo Helsinki-NLP/opus-mt-ROMANCE-en. Depois disso, o serviço roda em CPU com os arquivos locais e fica disponível apenas no endereço de loopback do computador.

Abra uma sessão de estudo de um cartão ou baralho, clique em **Traduzir para inglês** e revise a pergunta e a resposta na prévia. **Salvar tradução** disponibiliza o seletor **PT | EN**. Alternar o idioma mantém o cartão atual e o estado de revelação. As traduções aprovadas funcionam com o serviço desligado e ficam em `.neuralabs/study/translations/<id>.json`. Edições no original invalidam a tradução anterior na interface.

Para conferir a formatação, use **Função Exponencial** do baralho **Matematica** e o cartão **Teste de código — Python**. Fórmulas, código e links Markdown ficam fora da tradução. Compare também os termos técnicos do inglês antes de salvar.

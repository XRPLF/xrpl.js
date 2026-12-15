To run integration tests:
1. Run xrpld in standalone mode, either in a Docker container (preferred) or by installing xrpld.
  * Go to the top-level of the `xrpl.js` repo, just above the `packages` folder.
  * With Docker, run `docker run --rm -it --publish 6006:6006 --volume "$PWD/.ci-config:/etc/xrpld/" --name xrpld-service xrplf/xrpld:develop --standalone`. See [CONTRIBUTING.md](../../../../CONTRIBUTING.md#integration-tests) for what each option does.
  * Or [download and build xrpld](https://xrpl.org/docs/infrastructure/installation) and run `xrpld --standalone`. The tests need the amendments listed in the `[features]` section of `.ci-config/xrpld.cfg`, so enable them in your own config.
2. Run `npm run test:integration` or `npm run test:browser`

// A consulta ao portal da NFC-e fica desligada no Worker (precisa de Chrome).
export const chromium = {
  launch() {
    throw new Error('Navegador indisponível no Worker.');
  },
};
export default { chromium };

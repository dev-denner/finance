// O Worker usa o SQLite do Durable Object; este módulo só existe para o bundle resolver o import.
export default class Database {
  constructor() {
    throw new Error('better-sqlite3 não existe no Worker.');
  }
}

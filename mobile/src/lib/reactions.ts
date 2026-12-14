// Reação de carinho (RF04): o app guarda a última intenção por momento e a aplica ao
// servidor em série, com a versão de base. Respostas antigas não sobrescrevem intenções
// novas; após conflito, reaplica só se a intenção ainda difere do estado do servidor.

export type ReactionServerState = { active: boolean; version: number };
export type SetReactionResult =
  | ({ status: 'ok' } & ReactionServerState)
  | ({ status: 'conflict' } & ReactionServerState)
  | { status: 'unavailable' };

export type ReactionSender = (momentId: string, active: boolean, baseVersion: number) => Promise<SetReactionResult>;

type Entry = { desired: boolean; server: ReactionServerState; running: Promise<void> | null; unavailable: boolean };

export class ReactionSync {
  private entries = new Map<string, Entry>();

  constructor(
    private send: ReactionSender,
    private onChange: (momentId: string, visible: boolean) => void = () => {},
    private maxAttempts = 5,
  ) {}

  /** Estado que o servidor devolveu na leitura do mural. */
  seed(momentId: string, server: ReactionServerState) {
    const e = this.entries.get(momentId);
    if (!e) this.entries.set(momentId, { desired: server.active, server, running: null, unavailable: false });
    // Só aceita leitura mais nova que a que já conhecemos: uma lista antiga não desfaz um toque.
    else if (!e.running && server.version > e.server.version) Object.assign(e, { server, desired: server.active });
  }

  /** O que a interface mostra: a intenção mais recente. */
  visible(momentId: string): boolean {
    return this.entries.get(momentId)?.desired ?? false;
  }

  set(momentId: string, desired: boolean): Promise<void> {
    let e = this.entries.get(momentId);
    if (!e) {
      e = { desired, server: { active: false, version: 0 }, running: null, unavailable: false };
      this.entries.set(momentId, e);
    }
    e.desired = desired;
    this.onChange(momentId, desired);
    if (!e.running) {
      e.running = this.drain(momentId, e).finally(() => {
        e!.running = null;
      });
    }
    return e.running;
  }

  private async drain(momentId: string, e: Entry) {
    let attempts = 0;
    while (!e.unavailable && e.desired !== e.server.active && attempts < this.maxAttempts) {
      attempts++;
      const want = e.desired;
      let res: SetReactionResult;
      try {
        res = await this.send(momentId, want, e.server.version);
      } catch {
        return; // rede: fica a intenção local; a próxima sincronização tenta de novo
      }
      if (res.status === 'unavailable') {
        e.unavailable = true;
        e.desired = false;
        this.onChange(momentId, false);
        return;
      }
      // ok ou conflito: o servidor é a autoridade sobre versão e estado atual.
      e.server = { active: res.active, version: res.version };
    }
    if (e.desired !== e.server.active && attempts >= this.maxAttempts) {
      e.desired = e.server.active;
      this.onChange(momentId, e.desired);
    }
  }
}

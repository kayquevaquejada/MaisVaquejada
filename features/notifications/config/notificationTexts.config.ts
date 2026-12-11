export const NOTIFICATION_TEXTS = {
  newVaquejadaTitle: 'Nova vaquejada! 🐎',
  formatNewVaquejadaBody: (title: string, location: string, formattedDate: string) =>
    `${title} – ${location}, ${formattedDate}`,
  permissionExplainer: {
    homeTitle: 'Avise-me quando surgir uma nova vaquejada',
    homeDescription:
      'Receba um aviso em primeira mão quando novas vaquejadas oficiais forem publicadas na plataforma.',
    favoriteTitle: 'Ativar avisos desta vaquejada?',
    favoriteDescription:
      'Quer ser avisado quando esta vaquejada estiver chegando ou mudar de data?',
    allowButton: 'Ativar avisos',
    laterButton: 'Agora não',
    deniedTitle: 'Notificações desativadas no aparelho',
    deniedDescription:
      'Ative as notificações nas configurações do sistema para não perder novas vaquejadas nem lembretes das suas favoritas.',
    openSettingsButton: 'Abrir configurações',
  },
  channels: {
    newEvents: {
      id: 'novas_vaquejadas',
      name: 'Novas vaquejadas',
      description: 'Avisos de novas vaquejadas cadastradas e lembretes de favoritas.',
    },
    importantChanges: {
      id: 'alteracoes_importantes',
      name: 'Alterações importantes',
      description: 'Mudança de data, local, cancelamento ou adiamento de vaquejadas.',
    },
    general: {
      id: 'maisvaquejada_notifications',
      name: 'Geral',
      description: 'Avisos gerais, mensagens e interações no +VAQUEJADA.',
    },
  },
} as const;

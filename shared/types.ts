// Types shared by the app and the parts in shared/client.

export type NicknameAtOption = 'add' | 'remove' | 'original';
export type TextCasingOption = 'original' | 'uppercase' | 'lowercase' | 'titlecase';

export interface SmartTagsConfig {
  pattern: string;
  defaultProducerName: string;
  atSignOption: NicknameAtOption;
  casingOption: TextCasingOption;
  collaboratorSeparator: string;
  fallbackKey: string;
  fallbackBpm: string;
  fallbackDetune?: string;
}

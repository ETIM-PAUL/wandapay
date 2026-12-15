import { FlexWidget, TextWidget } from 'react-native-android-widget';

import { radius, colors } from '@/theme';
import { config } from '../../config';
import type { SalesView } from './sales-view';

type Hex = `#${string}`;
const color = colors as Record<keyof typeof colors, Hex>;

/** Today's sales for a shop. `view` is null until the shop has been opened once. */
export function SalesWidget({ view, message }: { view: SalesView | null; message: string }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: `${config.scheme}://shop` }}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        justifyContent: 'space-between',
        backgroundColor: color.background,
        borderRadius: radius.lg,
        padding: 12,
      }}
    >
      {view ? (
        <FlexWidget style={{ width: 'match_parent' }}>
          <TextWidget text="Today's sales" style={{ color: color.muted, fontSize: 12 }} />
          <TextWidget
            text={view.total}
            maxLines={1}
            style={{ color: color.text, fontSize: 24, fontWeight: 'bold' }}
          />
          <TextWidget
            text={view.count}
            maxLines={1}
            style={{ color: color.accent, fontSize: 13 }}
          />
        </FlexWidget>
      ) : (
        <TextWidget text={message} style={{ color: color.muted, fontSize: 13 }} />
      )}
      <TextWidget text="Wandapay Shop" maxLines={1} style={{ color: color.muted, fontSize: 9 }} />
    </FlexWidget>
  );
}

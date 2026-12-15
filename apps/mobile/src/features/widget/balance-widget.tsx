import { PRICE_ATTRIBUTION } from '@wandapay/shared';
import { radius, colors } from '@/theme';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

import { config } from '../../config';
import type { WidgetView } from './widget-data';

type Hex = `#${string}`;
const color = colors as Record<keyof typeof colors, Hex>;

/** `view` is null until a wallet is connected and read once. */
export function BalanceWidget({
  wide,
  view,
  message,
}: {
  wide: boolean;
  view: WidgetView | null;
  message: string;
}) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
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
          <TextWidget text="Spendable" style={{ color: color.muted, fontSize: 12 }} />
          <TextWidget
            text={view.spendable}
            maxLines={1}
            style={{ color: color.text, fontSize: wide ? 28 : 22, fontWeight: 'bold' }}
          />
          {wide && (
            <TextWidget
              text={`Total ${view.total}`}
              maxLines={1}
              style={{ color: color.muted, fontSize: 13 }}
            />
          )}
          {view.mover && (
            <TextWidget
              text={view.mover.text}
              maxLines={1}
              style={{
                color: view.mover.up ? color.accent : color.danger,
                fontSize: 13,
                fontWeight: 'bold',
              }}
            />
          )}
        </FlexWidget>
      ) : (
        <TextWidget text={message} style={{ color: color.muted, fontSize: 13 }} />
      )}

      <FlexWidget style={{ width: 'match_parent' }}>
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: `${config.scheme}://scan` }}
          accessibilityLabel="Scan"
          style={{
            width: 'match_parent',
            alignItems: 'center',
            backgroundColor: color.accent,
            borderRadius: radius.md,
            paddingVertical: 6,
          }}
        >
          <TextWidget
            text="Scan"
            style={{ color: color.onAccent, fontSize: 14, fontWeight: 'bold' }}
          />
        </FlexWidget>
        <TextWidget
          text={view ? `${PRICE_ATTRIBUTION} · ${view.updated}` : PRICE_ATTRIBUTION}
          maxLines={1}
          style={{ color: color.muted, fontSize: 9, marginTop: 3 }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}

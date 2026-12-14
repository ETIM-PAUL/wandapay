import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { fetchSnapshot, savedWidget } from './refresh';

registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, renderWidget }) => {
  if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return;
  // Draw what is saved straight away, then again once the new figures are in.
  renderWidget(await savedWidget(widgetInfo.widgetName));
  await fetchSnapshot();
  renderWidget(await savedWidget(widgetInfo.widgetName));
});

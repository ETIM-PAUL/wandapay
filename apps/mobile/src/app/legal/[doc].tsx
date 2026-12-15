import { useLocalSearchParams } from 'expo-router';
import { Text } from '@/components/typography';

import { Card, Screen, text } from '@/components/screen';
import { config } from '@/config';
import { LEGAL, LEGAL_UPDATED } from '@/features/legal/text';

export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const page = doc === 'terms' ? LEGAL.terms : LEGAL.privacy;
  return (
    <Screen>
      <Card>
        <Text style={text.title}>{page.title}</Text>
        <Text style={text.muted}>Updated {LEGAL_UPDATED}</Text>
      </Card>
      {page.sections.map((section) => (
        <Card key={section.heading}>
          <Text style={text.heading}>{section.heading}</Text>
          <Text style={text.body}>{section.body}</Text>
        </Card>
      ))}
      <Card>
        <Text style={text.heading}>Contact</Text>
        <Text style={text.body}>
          {config.supportEmail
            ? `Questions or data requests: ${config.supportEmail}`
            : 'Questions or data requests: use the contact details on the Wandapay page in the Solana dApp Store.'}
        </Text>
      </Card>
      <Text style={text.muted}>Data by CoinGecko API</Text>
    </Screen>
  );
}

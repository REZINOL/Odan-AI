import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS } from '../theme';
import { parseInlineSpans, parseMarkdownBlocks } from '../utils/markdown';

interface Props {
  content: string;
}

function InlineText({
  text,
  baseStyle,
}: {
  text: string;
  baseStyle?: object;
}) {
  const spans = useMemo(() => parseInlineSpans(text), [text]);

  return (
    <Text selectable style={[styles.bodyText, baseStyle]}>
      {spans.map((span, idx) => {
        if (span.type === 'bold') {
          return (
            <Text key={idx} style={styles.boldText}>
              {span.text}
            </Text>
          );
        }
        if (span.type === 'italic') {
          return (
            <Text key={idx} style={styles.italicText}>
              {span.text}
            </Text>
          );
        }
        if (span.type === 'code') {
          return (
            <Text key={idx} style={styles.inlineCode}>
              {` ${span.text} `}
            </Text>
          );
        }
        if (span.type === 'link') {
          return (
            <Text
              key={idx}
              style={styles.linkText}
              onPress={() => {
                Linking.openURL(span.url).catch(() => {});
              }}
            >
              {span.label}
            </Text>
          );
        }
        return <Text key={idx}>{span.text}</Text>;
      })}
    </Text>
  );
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await Clipboard.setStringAsync(code);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <View style={styles.codeCard}>
      <View style={styles.codeHeader}>
        <Text style={styles.codeLang}>{language || 'code'}</Text>
        <TouchableOpacity
          onPress={handleCopy}
          style={styles.copyBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons
            name={copied ? 'checkmark' : 'copy-outline'}
            size={14}
            color={copied ? COLORS.success : COLORS.textSecondary}
          />
          <Text
            style={[
              styles.copyText,
              copied && { color: COLORS.success },
            ]}
          >
            {copied ? '복사됨' : '복사'}
          </Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Text selectable style={styles.codeText}>
          {code}
        </Text>
      </ScrollView>
    </View>
  );
}

export const MarkdownMessage: React.FC<Props> = React.memo(({ content }) => {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  return (
    <View style={styles.container}>
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'code':
            return (
              <CodeBlock
                key={index}
                language={block.language}
                code={block.code}
              />
            );
          case 'heading': {
            const headingStyle =
              block.level === 1
                ? styles.h1
                : block.level === 2
                  ? styles.h2
                  : styles.h3;
            return (
              <InlineText
                key={index}
                text={block.text}
                baseStyle={headingStyle}
              />
            );
          }
          case 'blockquote':
            return (
              <View key={index} style={styles.blockquote}>
                <InlineText
                  text={block.text}
                  baseStyle={styles.blockquoteText}
                />
              </View>
            );
          case 'list_item':
            return (
              <View key={index} style={styles.listRow}>
                <Text style={styles.listMarker}>{block.marker}</Text>
                <View style={styles.listContent}>
                  <InlineText text={block.text} />
                </View>
              </View>
            );
          case 'hr':
            return <View key={index} style={styles.hr} />;
          case 'paragraph':
          default:
            return <InlineText key={index} text={block.text} />;
        }
      })}
    </View>
  );
});

const monoFont = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  bodyText: {
    color: COLORS.textPrimary,
    fontSize: 15.5,
    lineHeight: 24,
  },
  boldText: {
    fontWeight: '700',
    color: '#FFFFFF',
  },
  italicText: {
    fontStyle: 'italic',
  },
  inlineCode: {
    fontFamily: monoFont,
    fontSize: 13.5,
    backgroundColor: COLORS.surfaceElevated,
    color: COLORS.accentCyan,
    borderRadius: 4,
  },
  linkText: {
    color: COLORS.accentBlue,
    textDecorationLine: 'underline',
  },
  h1: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 4,
  },
  h2: {
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 4,
  },
  h3: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
    color: COLORS.accentBlue,
    marginTop: 2,
  },
  blockquote: {
    borderLeftWidth: 3,
    borderLeftColor: COLORS.accentPurple,
    paddingLeft: 12,
    paddingVertical: 2,
    backgroundColor: 'rgba(197, 138, 249, 0.06)',
    borderRadius: 4,
  },
  blockquoteText: {
    color: COLORS.textSecondary,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingLeft: 4,
  },
  listMarker: {
    color: COLORS.accentBlue,
    fontSize: 15,
    lineHeight: 24,
    width: 22,
    fontWeight: '600',
  },
  listContent: {
    flex: 1,
  },
  hr: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 4,
  },
  codeCard: {
    backgroundColor: COLORS.codeBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginVertical: 2,
  },
  codeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.codeHeaderBg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  codeLang: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'lowercase',
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  copyText: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  codeText: {
    fontFamily: monoFont,
    color: '#E6EDF3',
    fontSize: 13,
    lineHeight: 20,
    padding: 12,
  },
});

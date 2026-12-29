import React, { useState } from "react";
import { Modal, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Colors, FontFamily } from "../../../../constants/theme";
import { Pressable, Text } from "../../../localization/components";
import { AppIcon } from "../../ui/AppIcon";
import { ImageViewer } from "../../media/ImageViewer";
import type { MediaSource } from "../../media/MediaSource";
import {
  StoryImagePlaceholder,
  type StoryImagePlaceholderProps,
} from "./StoryImagePlaceholder";
export type StoryIllustrationProps = StoryImagePlaceholderProps & {
  source?: MediaSource;
  caption?: string;
  theme?: string;
};
export function StoryIllustration({
  source,
  caption = "Larawan ng aralin",
  ...props
}: StoryIllustrationProps) {
  const [expanded, setExpanded] = useState(false);
  const { width, height } = useWindowDimensions();
  if (!source) return <StoryImagePlaceholder {...props} />;

  const close = () => setExpanded(false);
  const diagram = (
    <View style={styles.imageSpace}>
      <ImageViewer source={source} label={caption} style={styles.image} />
    </View>
  );
  return (
    <>
      <Pressable
        testID="story-illustration-area"
        accessibilityRole="button"
        accessibilityLabel={caption}
        accessibilityHint="Enlarge diagram"
        onPress={() => setExpanded(true)}
        style={styles.preview}
      >
        {diagram}
        <View style={styles.enlarge}>
          <AppIcon name="search" size={15} color="primaryText" />
          <Text style={styles.label}>Enlarge diagram</Text>
        </View>
      </Pressable>
      {expanded && (
        <Modal visible onRequestClose={close} supportedOrientations={['portrait', 'landscape']}>
          <SafeAreaView style={styles.viewer} testID="story-diagram-viewer">
            <View style={[styles.viewer, width > height && styles.landscape]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={close}
                style={[styles.close, width > height && styles.landscapeClose]}
              >
                <AppIcon name="close" size={26} color="onPrimary" />
              </Pressable>
              {diagram}
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  preview: { width: "100%", height: "100%" },
  // Keep the controls outside the image, including on very short landscape screens.
  imageSpace: { flex: 1, minWidth: 0, minHeight: 0 },
  image: { minHeight: 0 },
  enlarge: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingTop: 5 },
  label: { fontFamily: FontFamily.rounded, fontWeight: "600", fontSize: 14, color: Colors.primary },
  viewer: { flex: 1, backgroundColor: Colors.primary },
  landscape: { flexDirection: "row-reverse" },
  landscapeClose: { alignSelf: "flex-start" },
  close: { alignSelf: "flex-end", width: 48, height: 48, justifyContent: "center", alignItems: "center" },
});

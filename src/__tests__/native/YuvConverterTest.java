package com.visioncameraplugininatvision;

import java.nio.ByteBuffer;
import java.util.Random;

public class YuvConverterTest {
    public static void main(String[] args) {
        handWrittenColors();
        // Planar, without and with padding at the end of the rows
        everyRectangleMatchesTheSamples(1, 0, false);
        everyRectangleMatchesTheSamples(1, 5, false);
        // Semi-planar, as most cameras deliver it: U and V are views of one interleaved buffer
        everyRectangleMatchesTheSamples(2, 0, false);
        everyRectangleMatchesTheSamples(2, 6, true);
        leavesThePlanesAsTheyAre();
        usesItsArrayAgain();
        System.out.println("YuvConverterTest ok");
    }

    /** An image of logical samples, and the planes a camera would deliver for it. */
    static class TestImage {
        final int width;
        final int height;
        final int[] y;
        final int[] u;
        final int[] v;
        ByteBuffer yPlane;
        ByteBuffer uPlane;
        ByteBuffer vPlane;
        int yRowStride;
        int uvRowStride;
        int uvPixelStride;

        TestImage(int width, int height, long seed) {
            this.width = width;
            this.height = height;
            Random random = new Random(seed);
            y = new int[width * height];
            u = new int[chromaWidth() * chromaHeight()];
            v = new int[chromaWidth() * chromaHeight()];
            for (int i = 0; i < y.length; i++) {
                y[i] = random.nextInt(256);
            }
            for (int i = 0; i < u.length; i++) {
                u[i] = random.nextInt(256);
                v[i] = random.nextInt(256);
            }
        }

        int chromaWidth() {
            return (width + 1) / 2;
        }

        int chromaHeight() {
            return (height + 1) / 2;
        }

        /** Padding is filled with a value that no conversion of the samples next to it gives. */
        void layOut(int pixelStride, int rowPadding, boolean direct) {
            yRowStride = width + rowPadding;
            uvPixelStride = pixelStride;
            uvRowStride = chromaWidth() * pixelStride + rowPadding;

            // As on a device, a plane ends with its last sample, not with a whole row
            yPlane = allocate(yRowStride * (height - 1) + width, direct);
            for (int row = 0; row < height; row++) {
                for (int column = 0; column < width; column++) {
                    yPlane.put(row * yRowStride + column, (byte) y[row * width + column]);
                }
            }

            int chromaLength = uvRowStride * (chromaHeight() - 1) + (chromaWidth() - 1) * pixelStride + 1;
            if (pixelStride == 2) {
                // V first, as in NV21: the U plane starts one byte later
                ByteBuffer interleaved = allocate(chromaLength + 1, direct);
                for (int row = 0; row < chromaHeight(); row++) {
                    for (int column = 0; column < chromaWidth(); column++) {
                        int index = row * uvRowStride + column * 2;
                        interleaved.put(index, (byte) v[row * chromaWidth() + column]);
                        interleaved.put(index + 1, (byte) u[row * chromaWidth() + column]);
                    }
                }
                interleaved.position(0).limit(chromaLength);
                vPlane = interleaved.slice();
                interleaved.limit(chromaLength + 1).position(1);
                uPlane = interleaved.slice();
            } else {
                uPlane = allocate(chromaLength, direct);
                vPlane = allocate(chromaLength, direct);
                for (int row = 0; row < chromaHeight(); row++) {
                    for (int column = 0; column < chromaWidth(); column++) {
                        int index = row * uvRowStride + column;
                        uPlane.put(index, (byte) u[row * chromaWidth() + column]);
                        vPlane.put(index, (byte) v[row * chromaWidth() + column]);
                    }
                }
            }
        }

        static ByteBuffer allocate(int length, boolean direct) {
            return direct ? ByteBuffer.allocateDirect(length) : ByteBuffer.allocate(length);
        }

        int[] convert(YuvConverter converter, int left, int top, int rectWidth, int rectHeight) {
            return converter.convert(
                yPlane, yRowStride, uPlane, vPlane, uvRowStride, uvPixelStride, left, top, rectWidth, rectHeight);
        }

        /** The color of a pixel with the JPEG conversion in floating point. */
        int[] expected(int column, int row) {
            double luma = y[row * width + column];
            double cb = u[(row / 2) * chromaWidth() + column / 2] - 128;
            double cr = v[(row / 2) * chromaWidth() + column / 2] - 128;
            return new int[] {
                clamp(luma + 1.402 * cr),
                clamp(luma - 0.344136 * cb - 0.714136 * cr),
                clamp(luma + 1.772 * cb)
            };
        }

        static int clamp(double value) {
            return (int) Math.max(0, Math.min(255, Math.round(value)));
        }
    }

    static void handWrittenColors() {
        // { Y, Cb, Cr } and the { red, green, blue } it stands for
        int[][][] colors = {
            {{0, 128, 128}, {0, 0, 0}},
            {{255, 128, 128}, {255, 255, 255}},
            {{128, 128, 128}, {128, 128, 128}},
            {{76, 85, 255}, {254, 0, 0}},
            {{150, 44, 21}, {0, 255, 1}},
            {{29, 255, 107}, {0, 0, 254}},
            // Out of range is cut off, not wrapped around
            {{255, 255, 255}, {255, 121, 255}},
            {{0, 0, 0}, {0, 135, 0}},
        };
        YuvConverter converter = new YuvConverter();
        for (int[][] color : colors) {
            ByteBuffer y = ByteBuffer.wrap(new byte[] {(byte) color[0][0]});
            ByteBuffer u = ByteBuffer.wrap(new byte[] {(byte) color[0][1]});
            ByteBuffer v = ByteBuffer.wrap(new byte[] {(byte) color[0][2]});
            int pixel = converter.convert(y, 1, u, v, 1, 1, 0, 0, 1, 1)[0];
            String name = "color of Y " + color[0][0] + " Cb " + color[0][1] + " Cr " + color[0][2];
            check(pixel >>> 24 == 0xff, name + " is opaque");
            check(
                ((pixel >> 16) & 0xff) == color[1][0] && ((pixel >> 8) & 0xff) == color[1][1] && (pixel & 0xff) == color[1][2],
                name + ", got " + ((pixel >> 16) & 0xff) + " " + ((pixel >> 8) & 0xff) + " " + (pixel & 0xff));
        }
    }

    static void everyRectangleMatchesTheSamples(int pixelStride, int rowPadding, boolean direct) {
        String layout = "pixel stride " + pixelStride + ", row padding " + rowPadding;
        YuvConverter converter = new YuvConverter();
        // Even and odd sizes: an odd one has a last chroma sample for a single column or row
        int[][] sizes = {{8, 6}, {7, 5}, {6, 9}, {1, 1}};
        for (int[] size : sizes) {
            TestImage image = new TestImage(size[0], size[1], 31L * size[0] + size[1]);
            image.layOut(pixelStride, rowPadding, direct);
            for (int left = 0; left < image.width; left++) {
                for (int top = 0; top < image.height; top++) {
                    for (int rectWidth = 1; left + rectWidth <= image.width; rectWidth++) {
                        for (int rectHeight = 1; top + rectHeight <= image.height; rectHeight++) {
                            int[] pixels = image.convert(converter, left, top, rectWidth, rectHeight);
                            for (int row = 0; row < rectHeight; row++) {
                                for (int column = 0; column < rectWidth; column++) {
                                    int pixel = pixels[row * rectWidth + column];
                                    int[] expected = image.expected(left + column, top + row);
                                    int[] actual = {(pixel >> 16) & 0xff, (pixel >> 8) & 0xff, pixel & 0xff};
                                    for (int channel = 0; channel < 3; channel++) {
                                        // The fixed point conversion rounds differently at most
                                        check(
                                            Math.abs(actual[channel] - expected[channel]) <= 1,
                                            layout + ": pixel " + (left + column) + "," + (top + row) + " of "
                                                + image.width + "x" + image.height + " in rectangle " + left + "," + top
                                                + " " + rectWidth + "x" + rectHeight + ", channel " + channel
                                                + ": expected " + expected[channel] + ", got " + actual[channel]);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    static void leavesThePlanesAsTheyAre() {
        TestImage image = new TestImage(8, 6, 1);
        image.layOut(2, 0, true);
        image.yPlane.position(3);
        image.uPlane.position(2);
        image.vPlane.position(1);
        image.convert(new YuvConverter(), 2, 2, 4, 4);
        check(image.yPlane.position() == 3, "position of the Y plane");
        check(image.uPlane.position() == 2, "position of the U plane");
        check(image.vPlane.position() == 1, "position of the V plane");
    }

    static void usesItsArrayAgain() {
        TestImage image = new TestImage(8, 6, 2);
        image.layOut(1, 0, false);
        YuvConverter converter = new YuvConverter();
        int[] large = image.convert(converter, 0, 0, 8, 6);
        int[] small = image.convert(converter, 2, 2, 2, 2);
        check(large == small, "a smaller rectangle uses the array of a larger one");
        check(large.length >= 48, "the array holds the largest rectangle");
    }

    static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }
}

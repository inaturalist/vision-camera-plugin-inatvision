package com.visioncameraplugininatvision;

import java.nio.ByteBuffer;

/**
 * Converts a part of a YUV_420_888 image to ARGB pixels. Only reads the rows and columns of that
 * part.
 *
 * <p>Has no Android imports, so that the unit tests can run it on a JVM. Keeps its buffers between
 * calls: not thread safe.
 */
public class YuvConverter {
  private byte[] yRow = new byte[0];
  private byte[] uRow = new byte[0];
  private byte[] vRow = new byte[0];
  private int[] pixels = new int[0];

  /**
   * The pixels of the rectangle, row by row, as opaque ARGB. The array is used again by the next
   * call, and can be longer than {@code width * height}.
   *
   * <p>With the full range BT.601 coefficients of JPEG, and with each chroma sample used for its
   * four pixels as it is. That is how a frame was read before, when it was compressed to a JPEG
   * and decoded again.
   *
   * @param y the Y plane, with a pixel stride of 1
   * @param u the U plane, with half the columns and rows of the Y plane
   * @param v the V plane, with the row and pixel stride of the U plane
   */
  public int[] convert(
      ByteBuffer y,
      int yRowStride,
      ByteBuffer u,
      ByteBuffer v,
      int uvRowStride,
      int uvPixelStride,
      int left,
      int top,
      int width,
      int height) {
    if (pixels.length < width * height) {
      pixels = new int[width * height];
    }
    int[] out = pixels;
    // The planes are read through copies, which leaves their positions alone
    ByteBuffer yPlane = y.duplicate();
    ByteBuffer uPlane = u.duplicate();
    ByteBuffer vPlane = v.duplicate();

    int firstChromaColumn = left / 2;
    int lastChromaColumn = (left + width - 1) / 2;
    // Up to the last sample: with a pixel stride of 2 a plane ends there
    int chromaLength = (lastChromaColumn - firstChromaColumn) * uvPixelStride + 1;
    if (yRow.length < width) {
      yRow = new byte[width];
    }
    if (uRow.length < chromaLength) {
      uRow = new byte[chromaLength];
      vRow = new byte[chromaLength];
    }

    int outIndex = 0;
    int loadedChromaRow = -1;
    for (int row = top; row < top + height; row++) {
      yPlane.position(row * yRowStride + left);
      yPlane.get(yRow, 0, width);

      int chromaRow = row / 2;
      if (chromaRow != loadedChromaRow) {
        int chromaStart = chromaRow * uvRowStride + firstChromaColumn * uvPixelStride;
        uPlane.position(chromaStart);
        uPlane.get(uRow, 0, chromaLength);
        vPlane.position(chromaStart);
        vPlane.get(vRow, 0, chromaLength);
        loadedChromaRow = chromaRow;
      }

      for (int column = 0; column < width; column++) {
        int chromaIndex = ((left + column) / 2 - firstChromaColumn) * uvPixelStride;
        int luma = yRow[column] & 0xff;
        int cb = (uRow[chromaIndex] & 0xff) - 128;
        int cr = (vRow[chromaIndex] & 0xff) - 128;
        // 16 bit fixed point: 1.402, 0.344136, 0.714136 and 1.772
        int red = luma + ((91881 * cr + 32768) >> 16);
        int green = luma - ((22554 * cb + 46802 * cr + 32768) >> 16);
        int blue = luma + ((116130 * cb + 32768) >> 16);
        out[outIndex++] = 0xff000000 | (clamp(red) << 16) | (clamp(green) << 8) | clamp(blue);
      }
    }
    return out;
  }

  private static int clamp(int value) {
    return value < 0 ? 0 : Math.min(value, 255);
  }
}

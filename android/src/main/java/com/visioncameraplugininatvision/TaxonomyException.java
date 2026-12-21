package com.visioncameraplugininatvision;

import java.io.IOException;

/** The taxonomy file could not be read, or has no taxa a model predicts. */
public class TaxonomyException extends IOException {
    public TaxonomyException(String message, Throwable cause) {
        super(message, cause);
    }
}

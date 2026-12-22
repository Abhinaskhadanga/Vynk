package in.connectchat.stable;
import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

// Only the verified installer file is addressable, never chat or WebView storage.
public final class UpdateProvider extends ContentProvider {
 static final Uri URI=Uri.parse("content://in.connectchat.stable.update/Vynk.apk");
 static final String TYPE="application/vnd.android.package-archive";
 static File file(Context c){return new File(c.getCacheDir(),"Vynk-update.apk");}
 public boolean onCreate(){return true;}
 public String getType(Uri u){return URI.equals(u)?TYPE:null;}
 public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
  if(!URI.equals(u)||!"r".equals(mode))throw new FileNotFoundException();
  return ParcelFileDescriptor.open(file(getContext()),ParcelFileDescriptor.MODE_READ_ONLY);
 }
 public Cursor query(Uri u,String[] cols,String a,String[] args,String order){
  if(!URI.equals(u))return null;
  if(cols==null)cols=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
  MatrixCursor c=new MatrixCursor(cols);
  MatrixCursor.RowBuilder r=c.newRow();
  for(String col:cols){
   if(OpenableColumns.DISPLAY_NAME.equals(col))r.add("Vynk.apk");
   else if(OpenableColumns.SIZE.equals(col))r.add(file(getContext()).length());
   else r.add(null);
  }
  return c;
 }
 public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
 public int update(Uri u,ContentValues v,String w,String[] a){throw new UnsupportedOperationException();}
 public int delete(Uri u,String w,String[] a){throw new UnsupportedOperationException();}
}
